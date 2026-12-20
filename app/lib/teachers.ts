import type { SupabaseClient } from "@supabase/supabase-js";

export type Assignment = { className: string; subjects: string[] };

export type TeacherFields = {
  fullName: string;
  phone: string;
  gender: string;
  employmentDate: string;
  dob?: string;
  address?: string;
  qualification?: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateTeacherFields(input: TeacherFields) {
  const fullName = String(input.fullName ?? "").trim();
  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false as const, error: "Enter the teacher's full name." };
  }
  const phone = String(input.phone ?? "").trim();
  if (!/^\+?[0-9 ()\-]{7,20}$/.test(phone)) {
    return { ok: false as const, error: "Enter a valid phone number." };
  }
  if (!["male", "female"].includes(input.gender)) {
    return { ok: false as const, error: "Choose a gender." };
  }
  if (!DATE.test(input.employmentDate ?? "")) {
    return { ok: false as const, error: "Choose the employment date." };
  }
  if (input.dob && !DATE.test(input.dob)) {
    return { ok: false as const, error: "Enter a valid date of birth." };
  }
  const clean = (value?: string) => String(value ?? "").trim().slice(0, 200) || null;
  return {
    ok: true as const,
    value: {
      full_name: fullName,
      phone,
      gender: input.gender,
      employment_date: input.employmentDate,
      dob: input.dob || null,
      address: clean(input.address),
      qualification: clean(input.qualification),
    },
  };
}

// Turns the class and subject names chosen on screen into class and subject IDs.
// Every class and subject must belong to the school, and each pair is only counted once.
export async function resolveAssignments(supabase: SupabaseClient, schoolId: string, assignments: unknown) {
  const list = Array.isArray(assignments) ? (assignments as Assignment[]) : [];
  if (list.length === 0) return { ok: true as const, pairs: [] as { class_id: string; subject_id: string }[] };

  const { data, error } = await supabase
    .from("classes")
    .select("id, class_name, class_subjects(subject_id, subjects(subject_name))")
    .eq("school_id", schoolId);
  if (error) return { ok: false as const, error: "Could not check the classes. Please try again." };

  const byName = new Map(
    (data as any[]).map((c) => {
      const subjects = new Map<string, string>();
      for (const row of c.class_subjects) {
        const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
        if (subject?.subject_name) subjects.set(subject.subject_name as string, row.subject_id as string);
      }
      return [c.class_name as string, { id: c.id as string, subjects }] as const;
    })
  );

  const pairs: { class_id: string; subject_id: string }[] = [];
  const seenClasses = new Set<string>();
  for (const item of list) {
    const schoolClass = byName.get(item?.className);
    if (!schoolClass) return { ok: false as const, error: "Please choose classes from your school." };
    if (seenClasses.has(schoolClass.id)) return { ok: false as const, error: "A class can only be added once." };
    seenClasses.add(schoolClass.id);

    const names = Array.isArray(item.subjects) ? [...new Set(item.subjects)] : [];
    if (names.length === 0) return { ok: false as const, error: `Choose a subject for ${item.className}.` };
    for (const name of names) {
      const subjectId = schoolClass.subjects.get(name);
      if (!subjectId) return { ok: false as const, error: `Please choose subjects taught in ${item.className}.` };
      pairs.push({ class_id: schoolClass.id, subject_id: subjectId });
    }
  }
  return { ok: true as const, pairs };
}
