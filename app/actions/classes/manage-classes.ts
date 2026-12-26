"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/app/lib/supabase/server";
import { SECTIONS, isSenior, placementMessage } from "@/app/lib/class-structure";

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

type Ctx = NonNullable<Awaited<ReturnType<typeof requireSchool>>>;

function refresh() {
  for (const path of ["/dashboard/classes", "/dashboard/students", "/dashboard/subjects", "/dashboard/teachers"]) {
    revalidatePath(path, "layout");
  }
  revalidatePath("/dashboard");
}

const clean = (value: unknown, min: number, max: number) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length >= min && text.length <= max ? text : null;
};

function sortFor(section: string, name: string) {
  const rank: Record<string, number> = { nursery: 1, primary: 2, junior_secondary: 3, senior_secondary: 4, other: 5 };
  const digits = name.match(/[0-9]+/)?.[0] ?? "0";
  return (rank[section] ?? 5) * 100 + parseInt(digits.slice(0, 6), 10);
}

async function classOf(ctx: Ctx, id: string) {
  if (!UUID.test(id)) return null;
  const { data } = await ctx.supabase
    .from("classes")
    .select("id, class_name, section, is_active")
    .eq("id", id)
    .eq("school_id", ctx.schoolId)
    .maybeSingle();
  return data as { id: string; class_name: string; section: string; is_active: boolean } | null;
}

async function activeStudentCount(ctx: Ctx, filter: { classId: string; armId?: string; departmentId?: string }) {
  let query = ctx.supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("school_id", ctx.schoolId)
    .eq("status", "active")
    .eq("class_id", filter.classId);
  if (filter.armId) query = query.eq("arm_id", filter.armId);
  if (filter.departmentId) query = query.eq("department_id", filter.departmentId);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

async function endClassTeachers(ctx: Ctx, classId: string, armId?: string) {
  let query = ctx.supabase.from("class_teachers").update({ ended_at: new Date().toISOString() }).eq("class_id", classId).is("ended_at", null);
  if (armId) query = query.eq("arm_id", armId);
  await query;
}

// ---- classes ----

export async function createClass(input: { name: string; section: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const name = clean(input.name, 2, 40);
    if (!name) return fail("Enter a class name of 2 to 40 characters.");
    if (!SECTIONS.some((s) => s.value === input.section)) return fail("Choose a school section.");

    const { error } = await ctx.supabase
      .from("classes")
      .insert({ school_id: ctx.schoolId, class_name: name, section: input.section, sort_order: sortFor(input.section, name) });
    if (error) {
      if (error.code === "23505") return fail("A class with that name already exists.");
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createClass failed", error);
    return fail("Could not add the class. Please try again.");
  }
}

export async function updateClass(input: { id: string; name: string; section: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const room = await classOf(ctx, input.id);
    if (!room) return fail("Class not found.");
    const name = clean(input.name, 2, 40);
    if (!name) return fail("Enter a class name of 2 to 40 characters.");
    if (!SECTIONS.some((s) => s.value === input.section)) return fail("Choose a school section.");

    if (isSenior(room.section) && !isSenior(input.section)) {
      const { count } = await ctx.supabase.from("class_departments").select("id", { count: "exact", head: true }).eq("class_id", room.id);
      if ((count ?? 0) > 0) return fail("This class has departments, so it must stay in Senior Secondary.");
    }

    // Students, subjects and teachers are linked by ID, so a rename changes nothing else
    const { error } = await ctx.supabase
      .from("classes")
      .update({ class_name: name, section: input.section, sort_order: sortFor(input.section, name) })
      .eq("id", room.id)
      .eq("school_id", ctx.schoolId);
    if (error) {
      if (error.code === "23505") return fail("A class with that name already exists.");
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateClass failed", error);
    return fail("Could not save the class. Please try again.");
  }
}

// Classes are never deleted. Deactivating needs an empty class so every student keeps a real class.
export async function setClassActive(input: { id: string; active: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const room = await classOf(ctx, input.id);
    if (!room) return fail("Class not found.");

    if (!input.active) {
      const enrolled = await activeStudentCount(ctx, { classId: room.id });
      if (enrolled > 0) return fail(`${enrolled} student(s) are still in this class. Move or promote them first.`);
      await endClassTeachers(ctx, room.id);
    }
    const { error } = await ctx.supabase.from("classes").update({ is_active: input.active }).eq("id", room.id).eq("school_id", ctx.schoolId);
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setClassActive failed", error);
    return fail("Could not update the class. Please try again.");
  }
}

// ---- arms ----

export async function createArm(input: { classId: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const room = await classOf(ctx, input.classId);
    if (!room) return fail("Class not found.");
    if (!room.is_active) return fail("Reactivate this class before adding arms.");
    const name = clean(input.name, 1, 30);
    if (!name) return fail("Enter an arm name of up to 30 characters.");

    const { error } = await ctx.supabase.from("class_arms").insert({ school_id: ctx.schoolId, class_id: room.id, name });
    if (error) {
      if (error.code === "23505") return fail("That arm already exists in this class.");
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createArm failed", error);
    return fail("Could not add the arm. Please try again.");
  }
}

export async function updateArm(input: { id: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Arm not found.");
    const name = clean(input.name, 1, 30);
    if (!name) return fail("Enter an arm name of up to 30 characters.");

    const { data, error } = await ctx.supabase.from("class_arms").update({ name }).eq("id", input.id).eq("school_id", ctx.schoolId).select("id");
    if (error) {
      if (error.code === "23505") return fail("That arm already exists in this class.");
      throw error;
    }
    if (!data?.length) return fail("Arm not found.");
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateArm failed", error);
    return fail("Could not save the arm. Please try again.");
  }
}

export async function setArmActive(input: { id: string; active: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Arm not found.");
    const { data: arm } = await ctx.supabase.from("class_arms").select("id, class_id").eq("id", input.id).eq("school_id", ctx.schoolId).maybeSingle();
    if (!arm) return fail("Arm not found.");

    if (!input.active) {
      const enrolled = await activeStudentCount(ctx, { classId: arm.class_id, armId: arm.id });
      if (enrolled > 0) return fail(`${enrolled} student(s) are still in this arm. Move them to another arm first.`);
      await endClassTeachers(ctx, arm.class_id, arm.id);
    }
    const { error } = await ctx.supabase.from("class_arms").update({ is_active: input.active }).eq("id", input.id);
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setArmActive failed", error);
    return fail("Could not update the arm. Please try again.");
  }
}

// ---- departments (senior secondary only) ----

export async function createDepartment(input: { classId: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const room = await classOf(ctx, input.classId);
    if (!room) return fail("Class not found.");
    if (!isSenior(room.section)) return fail("Departments are only available for senior secondary classes.");
    const name = clean(input.name, 1, 30);
    if (!name) return fail("Enter a department name of up to 30 characters.");

    const { error } = await ctx.supabase.from("class_departments").insert({ school_id: ctx.schoolId, class_id: room.id, name });
    if (error) {
      if (error.code === "23505") return fail("That department already exists in this class.");
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createDepartment failed", error);
    return fail("Could not add the department. Please try again.");
  }
}

export async function updateDepartment(input: { id: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Department not found.");
    const name = clean(input.name, 1, 30);
    if (!name) return fail("Enter a department name of up to 30 characters.");

    const { data, error } = await ctx.supabase.from("class_departments").update({ name }).eq("id", input.id).eq("school_id", ctx.schoolId).select("id");
    if (error) {
      if (error.code === "23505") return fail("That department already exists in this class.");
      throw error;
    }
    if (!data?.length) return fail("Department not found.");
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateDepartment failed", error);
    return fail("Could not save the department. Please try again.");
  }
}

export async function setDepartmentActive(input: { id: string; active: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Department not found.");
    const { data: department } = await ctx.supabase.from("class_departments").select("id, class_id").eq("id", input.id).eq("school_id", ctx.schoolId).maybeSingle();
    if (!department) return fail("Department not found.");

    if (!input.active) {
      const enrolled = await activeStudentCount(ctx, { classId: department.class_id, departmentId: department.id });
      if (enrolled > 0) return fail(`${enrolled} student(s) are still in this department. Move them first.`);
    }
    const { error } = await ctx.supabase.from("class_departments").update({ is_active: input.active }).eq("id", input.id);
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setDepartmentActive failed", error);
    return fail("Could not update the department. Please try again.");
  }
}

// ---- class teachers, placement and subjects ----

// One current class teacher per class, or per arm when the class has arms. A teacher may have several.
export async function assignClassTeacher(input: { classId: string; armId: string | null; teacherId: string | null }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const room = await classOf(ctx, input.classId);
    if (!room) return fail("Class not found.");
    if (!room.is_active) return fail("Reactivate this class before assigning a class teacher.");
    if (input.armId !== null && !UUID.test(input.armId)) return fail("Arm not found.");
    if (input.teacherId !== null && !UUID.test(input.teacherId)) return fail("Teacher not found.");

    const { data: arms } = await ctx.supabase.from("class_arms").select("id").eq("class_id", room.id).eq("is_active", true);
    if ((arms ?? []).length > 0 && input.armId === null) return fail("This class has arms, so choose a class teacher for each arm.");

    if (input.teacherId) {
      const { data: teacher } = await ctx.supabase.from("teachers").select("status").eq("id", input.teacherId).eq("school_id", ctx.schoolId).maybeSingle();
      if (!teacher) return fail("Teacher not found.");
      if (teacher.status !== "active") return fail("Only active teachers can be class teachers.");
    }
    const { error } = await ctx.supabase.rpc("assign_class_teacher", { p_class: room.id, p_arm: input.armId, p_teacher: input.teacherId });
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("assignClassTeacher failed", error);
    return fail("Could not change the class teacher. Please try again.");
  }
}

// Updates current student placement only. Earlier placements are kept automatically in student_class_history by a database trigger.
export async function placeStudents(input: { studentIds: string[]; classId: string; armId: string; departmentId: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const ids = [...new Set((input.studentIds ?? []).filter((id) => UUID.test(id)))];
    if (ids.length === 0) return fail("Choose at least one student.");
    if (ids.length > 200) return fail("Move up to 200 students at a time.");
    const room = await classOf(ctx, input.classId);
    if (!room) return fail("Choose a class to move them to.");
    if (!room.is_active) return fail("Choose an active class.");

    if (input.armId && !UUID.test(input.armId)) return fail("Choose a valid arm.");
    if (input.departmentId && !UUID.test(input.departmentId)) return fail("Choose a valid department.");
    const armId = input.armId || null;
    const departmentId = input.departmentId || null;

    const [{ data: activeArms, error: armsError }, { data: targetArm, error: armError }, { data: targetDepartment, error: departmentError }] = await Promise.all([
      ctx.supabase.from("class_arms").select("id").eq("class_id", room.id).eq("school_id", ctx.schoolId).eq("is_active", true),
      armId
        ? ctx.supabase.from("class_arms").select("id").eq("id", armId).eq("class_id", room.id).eq("school_id", ctx.schoolId).eq("is_active", true).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      departmentId
        ? ctx.supabase.from("class_departments").select("id").eq("id", departmentId).eq("class_id", room.id).eq("school_id", ctx.schoolId).eq("is_active", true).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (armsError || armError || departmentError) return fail("Could not verify the new placement. Please try again.");
    if ((activeArms ?? []).length > 0 && !armId) return fail("Choose an arm for this class.");
    if (armId && !targetArm) return fail("That arm is not available for this class.");
    if (departmentId && (!isSenior(room.section) || !targetDepartment)) return fail("That department is not available for this class.");

    // Only active students are moved. Inactive students (login blocked) are left where they are and reported as skipped.
    const { data, error } = await ctx.supabase
      .from("students")
      .update({ class_id: room.id, arm_id: armId, department_id: departmentId })
      .in("id", ids)
      .eq("school_id", ctx.schoolId)
      .eq("status", "active")
      .select("id");
    if (error) {
      console.error("placeStudents failed", error);
      return fail(placementMessage(error.message) ?? "Could not move the students. Please try again.");
    }
    refresh();
    const moved = data?.length ?? 0;
    return { success: true as const, moved, skipped: ids.length - moved };
  } catch (error) {
    console.error("placeStudents failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

// Senior secondary: a subject can be for every department (none ticked) or only some
export async function setSubjectDepartments(input: { classId: string; subjectId: string; departmentIds: string[] }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const room = await classOf(ctx, input.classId);
    if (!room) return fail("Class not found.");
    if (!UUID.test(input.subjectId)) return fail("Subject not found.");
    const wanted = [...new Set((input.departmentIds ?? []).filter((id) => UUID.test(id)))];

    const [link, departments, current] = await Promise.all([
      ctx.supabase.from("class_subjects").select("id").eq("class_id", room.id).eq("subject_id", input.subjectId).maybeSingle(),
      ctx.supabase.from("class_departments").select("id").eq("class_id", room.id),
      ctx.supabase.from("class_subject_departments").select("department_id").eq("class_id", room.id),
    ]);
    if (!link.data) return fail("This class does not offer that subject.");
    if (departments.error || current.error) return fail("Could not load the departments. Please try again.");
    const own = new Set((departments.data ?? []).map((d) => d.id as string));
    if (!wanted.every((id) => own.has(id))) return fail("Please choose departments from this class.");

    const { data: existing, error: existingError } = await ctx.supabase
      .from("class_subject_departments")
      .select("department_id")
      .eq("class_subject_id", link.data.id);
    if (existingError) throw existingError;
    const have = new Set((existing ?? []).map((row) => row.department_id as string));

    // Capture the non-null ID before callbacks so TypeScript can retain the narrowing.
    const classSubjectId = link.data.id;
    const additions = wanted.filter((id) => !have.has(id));
    if (additions.length > 0) {
      const { error } = await ctx.supabase
        .from("class_subject_departments")
        .insert(additions.map((department_id) => ({ class_subject_id: classSubjectId, department_id, class_id: room.id, school_id: ctx.schoolId })));
      if (error) throw error;
    }
    const removals = [...have].filter((id) => !wanted.includes(id));
    if (removals.length > 0) {
      const { error } = await ctx.supabase.from("class_subject_departments").delete().eq("class_subject_id", classSubjectId).in("department_id", removals);
      if (error) throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setSubjectDepartments failed", error);
    return fail("Could not save the departments. Please try again.");
  }
}
