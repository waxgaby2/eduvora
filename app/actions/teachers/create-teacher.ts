"use server";

import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { createClient } from "@/app/lib/supabase/server";
import { passwordProblem } from "@/app/lib/passwords";
import { resolveAssignments, validateTeacherFields, type Assignment } from "@/app/lib/teachers";

type CreateTeacherParams = {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  gender: string;
  employmentDate: string;
  dob?: string;
  address?: string;
  qualification?: string;
  assignments: Assignment[];
};

const fail = (error: string) => ({ success: false as const, error });

export async function createTeacher(params: CreateTeacherParams) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("Please log in again.");

    // The school comes from the session, never from the browser
    const { data: school } = await supabase.from("schools").select("id").eq("id", user.id).maybeSingle();
    if (!school) return fail("You are not allowed to add teachers.");

    const fields = validateTeacherFields(params);
    if (!fields.ok) return fail(fields.error);
    const email = String(params.email ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
    const problem = passwordProblem(String(params.password ?? ""));
    if (problem) return fail(problem);

    const resolved = await resolveAssignments(supabase, school.id, params.assignments);
    if (!resolved.ok) return fail(resolved.error);

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: params.password,
      email_confirm: true,
      user_metadata: { full_name: fields.value.full_name, role: "teacher" },
    });
    if (authError || !authData.user) {
      console.error("Create teacher login failed", authError);
      return fail(
        authError?.code === "email_exists"
          ? "That email is already in use."
          : "Could not create the teacher login."
      );
    }
    const teacherId = authData.user.id;

    // The administrator chose this password, so the teacher must replace it at first login
    const { error: insertError } = await supabaseAdmin.from("teachers").insert({
      id: teacherId,
      school_id: school.id,
      email,
      must_change_password: true,
      ...fields.value,
    });

    const { error: assignError } =
      insertError || resolved.pairs.length === 0
        ? { error: insertError }
        : await supabaseAdmin
            .from("teacher_assignments")
            .insert(resolved.pairs.map((pair) => ({ ...pair, teacher_id: teacherId, school_id: school.id })));

    if (insertError || assignError) {
      console.error("Save teacher failed", insertError ?? assignError);
      await supabaseAdmin.from("teachers").delete().eq("id", teacherId);
      const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(teacherId);
      if (cleanupError) console.error("Cleanup failed", cleanupError);
      return fail("Could not save the teacher. Please try again.");
    }

    const { count } = await supabaseAdmin
      .from("teachers")
      .select("id", { count: "exact", head: true })
      .eq("school_id", school.id);
    if (count !== null) {
      const { error } = await supabaseAdmin.from("schools").update({ teacher_counter: count }).eq("id", school.id);
      if (error) console.error("Teacher count update failed", error);
    }

    return { success: true as const };
  } catch (error) {
    console.error("createTeacher failed", error);
    return fail("Something went wrong. Please try again.");
  }
}
