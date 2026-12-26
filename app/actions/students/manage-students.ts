"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { createClient } from "@/app/lib/supabase/server";

const fail = (error: string) => ({ success: false as const, error });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The school always comes from the verified session, never from the browser.
// RLS and column permissions in the database enforce the same rule again.
async function requireSchool() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: school } = await supabase.from("schools").select("id").eq("id", user.id).maybeSingle();
  return school ? { supabase, schoolId: school.id as string } : null;
}

function refresh(id: string) {
  revalidatePath("/dashboard/students");
  revalidatePath(`/dashboard/students/${id}`);
  revalidatePath("/dashboard");
}

type UpdateStudentInput = {
  id: string;
  fullName: string;
  dob?: string;
  gender?: string;
  address?: string;
  parentName?: string;
  parentNumber?: string;
};

export async function updateStudent(input: UpdateStudentInput) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Student not found.");

    const fullName = String(input.fullName ?? "").trim();
    if (fullName.length < 2 || fullName.length > 100) return fail("Enter the student's full name.");
    const gender = input.gender ?? "";
    if (!["", "male", "female"].includes(gender)) return fail("Choose a valid gender.");
    const dob = input.dob || null;
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return fail("Enter a valid date of birth.");
    const clean = (value?: string) => String(value ?? "").trim().slice(0, 200);

    const { data, error } = await ctx.supabase
      .from("students")
      .update({
        full_name: fullName,
        dob,
        gender,
        address: clean(input.address),
        parent_name: clean(input.parentName),
        parent_number: clean(input.parentNumber),
      })
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .select("id");
    if (error) {
      console.error("updateStudent failed", error);
      return fail("Could not save the changes. Please try again.");
    }
    if (!data?.length) return fail("Student not found.");

    refresh(input.id);
    return { success: true as const };
  } catch (error) {
    console.error("updateStudent failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

// Deactivating also blocks the student's login. Nothing is ever deleted.
export async function setStudentStatus(input: { id: string; status: "active" | "inactive" }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Student not found.");
    if (!["active", "inactive"].includes(input.status)) return fail("Invalid status.");

    const { data, error } = await ctx.supabase
      .from("students")
      .update({ status: input.status })
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .select("id");
    if (error) {
      console.error("setStudentStatus failed", error);
      return fail("Could not update the student. Please try again.");
    }
    // Ownership is proven by the row above, so the privileged call is safe
    if (!data?.length) return fail("Student not found.");

    const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(input.id, {
      ban_duration: input.status === "inactive" ? "876000h" : "none",
    });
    if (banError) {
      console.error("Login update failed", banError);
      await ctx.supabase
        .from("students")
        .update({ status: input.status === "inactive" ? "active" : "inactive" })
        .eq("id", input.id)
        .eq("school_id", ctx.schoolId);
      return fail("Could not update the student's login. Nothing was changed.");
    }

    refresh(input.id);
    return { success: true as const };
  } catch (error) {
    console.error("setStudentStatus failed", error);
    return fail("Something went wrong. Please try again.");
  }
}
