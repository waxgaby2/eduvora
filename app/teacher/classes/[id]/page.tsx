import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import { requirePortal } from "@/app/lib/db/role";
import { TeacherFrame } from "@/app/components/portal/frames";
import { Card, Chips } from "@/app/components/portal/ui";

export const metadata = { title: "Class" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Teaching = { class_id: string; arm_id: string | null; class_name: string; subjects: string[] };
type Looked = { class_id: string; arm_id: string | null; class_name: string; student_count: number };

// One classroom at a time: each arm's students are separate from every other arm
export default async function TeacherClassPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ arm?: string }> }) {
  const { id } = await params;
  const { arm: armParam } = await searchParams;
  if (!UUID.test(id) || (armParam && !UUID.test(armParam))) notFound();
  await requirePortal("teacher");
  const arm = armParam ?? null;

  const supabase = await createClient();
  const [teaching, mine, students] = await Promise.all([
    supabase.rpc("my_teaching"),
    supabase.rpc("my_class_teacher_classes"),
    supabase.rpc("my_class_students", { p_class: id, p_arm: arm }),
  ]);
  if (teaching.error || mine.error || students.error) throw new Error("Could not load this class.");

  const subjectClasses = (teaching.data ?? []) as Teaching[];
  const classTeacherOf = (mine.data ?? []) as Looked[];
  // Only classes assigned to this teacher can be opened; a class-wide subject teacher may open any arm
  const asClassTeacher = classTeacherOf.find((c) => c.class_id === id && c.arm_id === arm);
  const asSubjectTeacher = subjectClasses.find((c) => c.class_id === id && (c.arm_id === null || c.arm_id === arm));
  if (!asClassTeacher && !asSubjectTeacher) notFound();
  const name = (asClassTeacher ?? asSubjectTeacher)!.class_name;

  const all = [...new Map([...classTeacherOf, ...subjectClasses].map((c) => [`${c.class_id}:${c.arm_id ?? ""}`, c])).values()].sort((a, b) => a.class_name.localeCompare(b.class_name, undefined, { numeric: true }));
  const rows = (students.data ?? []) as { full_name: string; student_id: string; gender: string | null; department: string | null }[];

  return (
    <TeacherFrame>
      {all.length > 1 && (
        <nav aria-label="Your classes" className="flex gap-2 overflow-x-auto pb-1">
          {all.map((c) => {
            const active = c.class_id === id && c.arm_id === arm;
            return (
              <Link
                key={`${c.class_id}:${c.arm_id}`}
                href={`/teacher/classes/${c.class_id}${c.arm_id ? `?arm=${c.arm_id}` : ""}`}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-xl px-3 py-2 text-sm font-medium ${active ? "bg-[var(--brand-soft,#eef2ff)] text-[var(--brand,#4338ca)]" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"}`}
              >
                {c.class_name}
              </Link>
            );
          })}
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
          <p className="text-sm text-slate-500">There are no active students here yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((s) => (
              <li key={s.student_id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900">{s.full_name}</span>
                  {s.department && <span className="block truncate text-xs text-slate-500">{s.department}</span>}
                </span>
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
