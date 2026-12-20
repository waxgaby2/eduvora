import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { Card, Chips } from "@/app/components/portal/ui";
import { SubjectActions } from "@/app/components/dashboard/subject/subject-actions";
import { SubjectClassesButton } from "@/app/components/dashboard/subject/checklist-dialogs";
import { SubjectTeachers } from "@/app/components/dashboard/subject/subject-teachers";

export const metadata = { title: "Subject" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Filtering by the verified school means another school's subject simply is not found
  const supabase = await createClient();
  const [subject, classesRes, linksRes, teachersRes, teachingRes] = await Promise.all([
    supabase.from("subjects").select("id, subject_name").eq("id", id).eq("school_id", school.id).maybeSingle(),
    supabase.from("classes").select("id, class_name").eq("school_id", school.id),
    supabase.from("class_subjects").select("class_id").eq("subject_id", id),
    supabase.from("teachers").select("id, full_name, status").eq("school_id", school.id),
    supabase.from("teacher_assignments").select("teacher_id, class_id").eq("school_id", school.id).eq("subject_id", id),
  ]);
  if (subject.error || classesRes.error || linksRes.error || teachersRes.error || teachingRes.error) {
    throw new Error("Could not load this subject.");
  }
  if (!subject.data) notFound();

  const name = subject.data.subject_name as string;
  const classes = (classesRes.data ?? []).sort((a, b) => natural(a.class_name, b.class_name));
  const offeredIds = new Set((linksRes.data ?? []).map((l) => l.class_id as string));
  const teacherName = new Map((teachersRes.data ?? []).map((t) => [t.id as string, (t.full_name as string) || "Unnamed teacher"]));

  const rows = classes
    .filter((c) => offeredIds.has(c.id))
    .map((c) => ({
      classId: c.id as string,
      className: c.class_name as string,
      teachers: (teachingRes.data ?? [])
        .filter((row) => row.class_id === c.id)
        .map((row) => ({ id: row.teacher_id as string, name: teacherName.get(row.teacher_id) ?? "Unknown teacher" })),
    }));
  const available = (teachersRes.data ?? [])
    .filter((t) => t.status === "active")
    .map((t) => ({ id: t.id as string, name: (t.full_name as string) || "Unnamed teacher" }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/dashboard/subjects" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} aria-hidden /> All subjects
      </Link>

      <section className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:rounded-3xl sm:p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{name}</h1>
          <p className="mt-1 text-sm text-slate-500">{`Offered in ${rows.length} ${rows.length === 1 ? "class" : "classes"}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SubjectClassesButton
            subjectId={id}
            subjectName={name}
            classes={classes.map((c) => ({ id: c.id, label: c.class_name }))}
            selected={[...offeredIds]}
          />
          <SubjectActions id={id} name={name} />
        </div>
      </section>

      <Card title="Classes offering this subject">
        <Chips items={rows.map((r) => r.className)} empty="No class offers this subject yet. Use Manage classes to add some." />
      </Card>

      <Card title="Teachers">
        <SubjectTeachers subjectId={id} rows={rows} available={available} />
      </Card>
    </div>
  );
}
