"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/app/lib/supabase/server";
import { LEVELS } from "@/app/lib/classes";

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
  revalidatePath("/dashboard/subjects", "layout");
  revalidatePath("/dashboard/teachers", "layout");
  revalidatePath("/dashboard");
}

const cleanName = (value: unknown, min: number, max: number) => {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  return name.length >= min && name.length <= max ? name : null;
};

// Removing a subject from a class is refused while a teacher teaches it there
async function blockedRemoval(ctx: Ctx, removals: { classId: string; subjectId: string }[]) {
  if (removals.length === 0) return null;
  const [subjects, classes] = await Promise.all([
    ctx.supabase.from("subjects").select("id, subject_name").eq("school_id", ctx.schoolId),
    ctx.supabase.from("classes").select("id, class_name").eq("school_id", ctx.schoolId),
  ]);
  if (subjects.error || classes.error) return "Could not check the current assignments. Please try again.";
  const subjectName = new Map((subjects.data ?? []).map((s) => [s.id as string, s.subject_name as string]));
  const className = new Map((classes.data ?? []).map((c) => [c.id as string, c.class_name as string]));

  for (const removal of removals) {
    const { data, error } = await ctx.supabase
      .from("teacher_assignments")
      .select("teachers(full_name)")
      .eq("school_id", ctx.schoolId)
      .eq("class_id", removal.classId)
      .eq("subject_id", removal.subjectId);
    if (error) return "Could not check the current assignments. Please try again.";
    if (data && data.length > 0) {
      const names = (data as any[])
        .map((row) => (Array.isArray(row.teachers) ? row.teachers[0]?.full_name : row.teachers?.full_name))
        .filter(Boolean)
        .join(", ");
      return `${subjectName.get(removal.subjectId) ?? "That subject"} is taught in ${className.get(removal.classId) ?? "that class"} by ${names || "a teacher"}. Remove that teacher assignment first.`;
    }
  }
  return null;
}

export async function createSubject(input: { name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const name = cleanName(input.name, 2, 60);
    if (!name) return fail("Enter a subject name of 2 to 60 characters.");

    const { data, error } = await ctx.supabase
      .from("subjects")
      .insert({ school_id: ctx.schoolId, subject_name: name })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return fail("A subject with that name already exists.");
      console.error("createSubject failed", error);
      return fail("Could not add the subject. Please try again.");
    }
    refresh();
    return { success: true as const, id: data.id as string };
  } catch (error) {
    console.error("createSubject failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

// Teachers are linked by ID, so a rename needs nothing else to change
export async function renameSubject(input: { id: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Subject not found.");
    const name = cleanName(input.name, 2, 60);
    if (!name) return fail("Enter a subject name of 2 to 60 characters.");

    const { data, error } = await ctx.supabase
      .from("subjects")
      .update({ subject_name: name })
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .select("id");
    if (error) {
      if (error.code === "23505") return fail("A subject with that name already exists.");
      console.error("renameSubject failed", error);
      return fail("Could not rename the subject. Please try again.");
    }
    if (!data?.length) return fail("Subject not found.");
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("renameSubject failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

// A subject is only deleted when nothing depends on it
export async function deleteSubject(input: { id: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Subject not found.");

    const { data: subject } = await ctx.supabase
      .from("subjects")
      .select("subject_name")
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .maybeSingle();
    if (!subject) return fail("Subject not found.");

    const [links, teachers] = await Promise.all([
      ctx.supabase.from("class_subjects").select("id", { count: "exact", head: true }).eq("subject_id", input.id),
      ctx.supabase.from("teacher_assignments").select("id", { count: "exact", head: true }).eq("school_id", ctx.schoolId).eq("subject_id", input.id),
    ]);
    if (links.error || teachers.error) return fail("Could not check where this subject is used. Please try again.");
    if ((teachers.count ?? 0) > 0) {
      return fail(`${subject.subject_name} is assigned to teachers in ${teachers.count} class(es). Remove those assignments first.`);
    }
    if ((links.count ?? 0) > 0) {
      return fail(`${subject.subject_name} is offered in ${links.count} class(es). Remove it from those classes first.`);
    }

    const { error } = await ctx.supabase.from("subjects").delete().eq("id", input.id).eq("school_id", ctx.schoolId);
    if (error) {
      console.error("deleteSubject failed", error);
      return fail("This subject is still in use and was not deleted.");
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("deleteSubject failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

// Replaces the classes that offer one subject
export async function setSubjectClasses(input: { subjectId: string; classIds: string[] }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.subjectId)) return fail("Subject not found.");
    const wanted = [...new Set((input.classIds ?? []).filter((id) => UUID.test(id)))];

    const [subject, classes, current] = await Promise.all([
      ctx.supabase.from("subjects").select("id").eq("id", input.subjectId).eq("school_id", ctx.schoolId).maybeSingle(),
      ctx.supabase.from("classes").select("id").eq("school_id", ctx.schoolId),
      ctx.supabase.from("class_subjects").select("class_id").eq("subject_id", input.subjectId),
    ]);
    if (!subject.data) return fail("Subject not found.");
    if (classes.error || current.error) return fail("Could not load the current classes. Please try again.");
    const own = new Set((classes.data ?? []).map((c) => c.id as string));
    if (!wanted.every((id) => own.has(id))) return fail("Please choose classes from your school.");

    const have = new Set((current.data ?? []).map((row) => row.class_id as string));
    const additions = wanted.filter((id) => !have.has(id));
    const removals = [...have].filter((id) => !wanted.includes(id));

    const blocked = await blockedRemoval(ctx, removals.map((classId) => ({ classId, subjectId: input.subjectId })));
    if (blocked) return fail(blocked);

    if (additions.length > 0) {
      const { error } = await ctx.supabase
        .from("class_subjects")
        .insert(additions.map((class_id) => ({ class_id, subject_id: input.subjectId })));
      if (error) throw error;
    }
    if (removals.length > 0) {
      const { error } = await ctx.supabase
        .from("class_subjects")
        .delete()
        .eq("subject_id", input.subjectId)
        .in("class_id", removals);
      if (error) throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setSubjectClasses failed", error);
    return fail("Could not save the classes. Please try again.");
  }
}

// Replaces the subjects offered by one class
export async function setClassSubjects(input: { classId: string; subjectIds: string[] }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.classId)) return fail("Class not found.");
    const wanted = [...new Set((input.subjectIds ?? []).filter((id) => UUID.test(id)))];

    const [schoolClass, subjects, current] = await Promise.all([
      ctx.supabase.from("classes").select("id").eq("id", input.classId).eq("school_id", ctx.schoolId).maybeSingle(),
      ctx.supabase.from("subjects").select("id").eq("school_id", ctx.schoolId),
      ctx.supabase.from("class_subjects").select("subject_id").eq("class_id", input.classId),
    ]);
    if (!schoolClass.data) return fail("Class not found.");
    if (subjects.error || current.error) return fail("Could not load the current subjects. Please try again.");
    const own = new Set((subjects.data ?? []).map((s) => s.id as string));
    if (!wanted.every((id) => own.has(id))) return fail("Please choose subjects from your school.");

    const have = new Set((current.data ?? []).map((row) => row.subject_id as string));
    const additions = wanted.filter((id) => !have.has(id));
    const removals = [...have].filter((id) => !wanted.includes(id));

    const blocked = await blockedRemoval(ctx, removals.map((subjectId) => ({ classId: input.classId, subjectId })));
    if (blocked) return fail(blocked);

    if (additions.length > 0) {
      const { error } = await ctx.supabase
        .from("class_subjects")
        .insert(additions.map((subject_id) => ({ class_id: input.classId, subject_id })));
      if (error) throw error;
    }
    if (removals.length > 0) {
      const { error } = await ctx.supabase
        .from("class_subjects")
        .delete()
        .eq("class_id", input.classId)
        .in("subject_id", removals);
      if (error) throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setClassSubjects failed", error);
    return fail("Could not save the subjects. Please try again.");
  }
}

// Teacher + class + subject, linked by ID. The database only allows subjects the class offers.
export async function assignTeacherSubject(input: { teacherId: string; classId: string; subjectId: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (![input.teacherId, input.classId, input.subjectId].every((id) => UUID.test(id))) return fail("Not found.");

    const [teacher, link] = await Promise.all([
      ctx.supabase.from("teachers").select("id, status").eq("id", input.teacherId).eq("school_id", ctx.schoolId).maybeSingle(),
      ctx.supabase.from("class_subjects").select("id").eq("class_id", input.classId).eq("subject_id", input.subjectId).maybeSingle(),
    ]);
    if (!teacher.data) return fail("Teacher not found.");
    if (teacher.data.status !== "active") return fail("Only active teachers can be assigned.");
    if (!link.data) return fail("That class does not offer this subject.");

    const { error } = await ctx.supabase
      .from("teacher_assignments")
      .insert({ teacher_id: input.teacherId, school_id: ctx.schoolId, class_id: input.classId, subject_id: input.subjectId });
    if (error) {
      if (error.code === "23505") return fail("That teacher is already assigned to this subject in this class.");
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("assignTeacherSubject failed", error);
    return fail("Could not assign the teacher. Please try again.");
  }
}

export async function unassignTeacherSubject(input: { teacherId: string; classId: string; subjectId: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (![input.teacherId, input.classId, input.subjectId].every((id) => UUID.test(id))) return fail("Not found.");

    const { data, error } = await ctx.supabase
      .from("teacher_assignments")
      .delete()
      .eq("teacher_id", input.teacherId)
      .eq("class_id", input.classId)
      .eq("subject_id", input.subjectId)
      .eq("school_id", ctx.schoolId)
      .select("id");
    if (error) throw error;
    if (!data?.length) return fail("That assignment was not found.");
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("unassignTeacherSubject failed", error);
    return fail("Could not remove the assignment. Please try again.");
  }
}

export async function createClass(input: { level: string; stream: string; displayName: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!LEVELS.includes(input.level)) return fail("Choose an academic level.");
    const stream = String(input.stream ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
    const name = cleanName(input.displayName, 2, 40);
    if (!name) return fail("Enter a class name of 2 to 40 characters.");

    const { error } = await ctx.supabase
      .from("classes")
      .insert({ school_id: ctx.schoolId, class_name: name, level: input.level, stream: stream || null });
    if (error) {
      if (error.code === "23505") return fail("A class with that name already exists.");
      console.error("createClass failed", error);
      return fail("Could not add the class. Please try again.");
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createClass failed", error);
    return fail("Something went wrong. Please try again.");
  }
}
