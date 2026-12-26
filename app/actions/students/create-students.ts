"use server";

import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { createClient } from "@/app/lib/supabase/server";
import { isSenior, placementMessage } from "@/app/lib/class-structure";

type CreateStudentParams = {
  schoolId: string;
  fullName: string;
  classId: string;
  armId: string;
  departmentId: string;
  email: string;
  password: string;
  gender: string;
  dob?: string;
  address: string;
  parent_name: string;
  parent_number: string;
};

const fail = (error: string) => ({ success: false as const, error });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createStudent(params: CreateStudentParams) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("Please log in again.");

    // RLS only returns the caller's own school
    const { data: school } = await supabase
      .from("schools")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    if (!school || params.schoolId !== school.id) {
      return fail("You are not allowed to add students.");
    }

    const fullName = String(params.fullName ?? "").trim();
    const email = String(params.email ?? "").trim();
    const password = String(params.password ?? "");
    if (!fullName || !email) return fail("Name and email are required.");
    if (!UUID.test(params.classId ?? "")) return fail("Please choose a class.");
    if (password.length < 8) return fail("Password must be at least 8 characters.");

    // Check the placement before any login is created. The database checks it again.
    const armId = params.armId && UUID.test(params.armId) ? params.armId : null;
    const departmentId = params.departmentId && UUID.test(params.departmentId) ? params.departmentId : null;
    const [classRes, armsRes] = await Promise.all([
      supabase.from("classes").select("id, is_active, section").eq("id", params.classId).eq("school_id", school.id).maybeSingle(),
      supabase.from("class_arms").select("id").eq("class_id", params.classId).eq("is_active", true),
    ]);
    if (classRes.error || armsRes.error) return fail("Could not check the class. Please try again.");
    if (!classRes.data) return fail("Please choose a class from your school.");
    if (!classRes.data.is_active) return fail("That class is not active.");
    const arms = armsRes.data ?? [];
    if (arms.length > 0 && !armId) return fail("Choose an arm for this class.");
    if (armId && !arms.some((a) => a.id === armId)) return fail("That arm does not belong to the chosen class.");
    if (departmentId) {
      if (!isSenior(classRes.data.section)) return fail("Departments are only for senior secondary classes.");
      const { data: department } = await supabase
        .from("class_departments")
        .select("id")
        .eq("id", departmentId)
        .eq("class_id", params.classId)
        .eq("is_active", true)
        .maybeSingle();
      if (!department) return fail("That department does not belong to the chosen class.");
    }

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: "student" },
      });
    if (authError || !authData.user) {
      console.error("Create user failed", authError);
      return fail(
        authError?.code === "email_exists"
          ? "That email is already in use."
          : "Could not create the student login."
      );
    }

    const { data: studentCode, error: codeError } = await supabaseAdmin.rpc(
      "next_student_code",
      { p_school: school.id }
    );

    const { error: studentError } = codeError
      ? { error: codeError }
      : await supabaseAdmin.from("students").insert({
          id: authData.user.id,
          school_id: school.id,
          student_id: studentCode,
          full_name: fullName,
          email,
          class_id: params.classId,
          arm_id: armId,
          department_id: departmentId,
          gender: params.gender,
          dob: params.dob || null,
          address: params.address,
          parent_name: params.parent_name,
          parent_number: params.parent_number,
        });

    if (studentError) {
      console.error("Save student failed", studentError);
      const { error: cleanupError } =
        await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      if (cleanupError) console.error("Cleanup failed", cleanupError);
      return fail(placementMessage(studentError.message) ?? "Could not save the student. Please try again.");
    }

    return { success: true as const, studentCode: studentCode as string };
  } catch (error) {
    console.error("createStudent failed", error);
    return fail("Something went wrong. Please try again.");
  }
}
