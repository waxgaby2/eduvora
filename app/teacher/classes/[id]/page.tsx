import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import { requirePortal } from "@/app/lib/db/role";
import { TeacherFrame } from "@/app/components/portal/frames";
import { Card, Chips } from "@/app/components/portal/ui";

export const metadata = { title: "Class" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Teaching = { class_id: string; class_name: string; subjects: string[] };
type Looked = { class_id: string; class_name: string; student_count: number };

// One classroom at a time: its students are separate from every other class
export default async function TeacherClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  await requirePortal("teacher");

  const supabase = await createClient();
  const [teaching, mine, students] = await Promise.all([
    supabase.rpc("my_teaching"),
    supabase.rpc("my_class_teacher_classes"),
    supabase.rpc("my_class_students", { p_class: id }),
  ]);
  if (teaching.error || mine.error || students.error) throw new Error("Could not load this class.");

  const subjectClasses = (teaching.data ?? []) as Teaching[];
  const classTeacherOf = (mine.data ?? []) as Looked[];
  const asClassTeacher = classTeacherOf.find((c) => c.class_id === id);
  const asSubjectTeacher = subjectClasses.find((c) => c.class_id === id);
  // Only classes assigned to this teacher can be opened
  if (!asClassTeacher && !asSubjectTeacher) notFound();
  const name = (asClassTeacher ?? asSubjectTeacher)!.class_name;

  const all = [...new Map([...classTeacherOf, ...subjectClasses].map((c) => [c.class_id, c.class_name])).entries()].sort(([, a], [, b]) => a.localeCompare(b, undefined, { numeric: true }));
  const rows = (students.data ?? []) as { full_name: string; student_id: string; gender: string | null }[];

  return (
    <TeacherFrame>
      {all.length > 1 && (
        <nav aria-label="Your classes" className="flex gap-2 overflow-x-auto pb-1">
          {all.map(([classId, className]) => (
            <Link
              key={classId}
              href={`/teacher/classes/${classId}`}
              aria-current={classId === id ? "page" : undefined}
              className={`shrink-0 rounded-xl px-3 py-2 text-sm font-medium ${classId === id ? "bg-[var(--brand-soft,#eef2ff)] text-[var(--brand,#4338ca)]" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"}`}
            >
              {className}
            </Link>
          ))}
        </nav>
      )}

      <div>
        <h1 className="text-2xl font-bold">{name}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {[asClassTeacher && "You are the class teacher", asSubjectTeacher && "You teach a subject here"].filter(Boolean).join(" \u00b7 ")}
        </p>
      </div>

      {asSubjectTeacher && (
        <Card title="Your subjects in this class">
          <Chips items={asSubjectTeacher.subjects} empty="No subjects assigned." />
        </Card>
      )}

      <Card title={`Students (${rows.length})`}>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500">There are no active students in this class yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((s) => (
              <li key={s.student_id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 truncate font-medium text-slate-900">{s.full_name}</span>
                <span className="shrink-0 font-mono text-xs text-slate-500">{s.student_id}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Attendance">
        <p className="text-sm text-slate-500">Attendance for this class is not available yet.</p>
      </Card>
    </TeacherFrame>
  );
}
