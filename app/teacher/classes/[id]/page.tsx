import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import { requirePortal } from "@/app/lib/db/role";
import { TeacherFrame } from "@/app/components/portal/frames";
import { Card, Chips } from "@/app/components/portal/ui";
import { RollCall, type RosterRow } from "@/app/components/attendance/roll-call";
import { todayInSchool, type AttendanceStatus } from "@/app/lib/attendance-date";

export const metadata = { title: "Class" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Teaching = { class_id: string; arm_id: string | null; class_name: string; subjects: string[] };
type Looked = { class_id: string; arm_id: string | null; class_name: string; student_count: number };
type Supabase = Awaited<ReturnType<typeof createClient>>;
type SummaryRow = {
  student_id: string;
  full_name: string;
  present: number;
  absent: number;
  late: number;
  excused: number;
  days_marked: number;
  attendance_rate: number | null;
};
type AttendanceView =
  | { mode: "roll-call"; students: RosterRow[]; initial: Record<string, AttendanceStatus>; submitted: boolean; termName: string | null }
  | { mode: "read-only"; termName: string | null; rows: SummaryRow[] }
  | { error: string };

// The class teacher's view: today's roll call, with their own draft and the submitted state
async function loadRollCall(supabase: Supabase, classId: string, arm: string | null, today: string): Promise<AttendanceView> {
  let records = supabase.from("attendance_records").select("student_id, status").eq("class_id", classId).eq("attendance_date", today);
  let days = supabase.from("attendance_days").select("status").eq("class_id", classId).eq("attendance_date", today);
  records = arm ? records.eq("arm_id", arm) : records.is("arm_id", null);
  days = arm ? days.eq("arm_id", arm) : days.is("arm_id", null);

  const [roster, recs, day, term] = await Promise.all([
    supabase.rpc("attendance_roster", { p_class: classId, p_arm: arm }),
    records,
    days.maybeSingle(),
    supabase.rpc("current_attendance_term", { p_class: classId, p_arm: arm }),
  ]);
  if (roster.error || recs.error || day.error || term.error) return { error: "Could not load attendance." };

  const current = (term.data ?? [])[0] as { term_name: string; session_name: string } | undefined;
  return {
    mode: "roll-call",
    students: (roster.data ?? []) as RosterRow[],
    initial: Object.fromEntries((recs.data ?? []).map((r) => [r.student_id, r.status as AttendanceStatus])),
    submitted: day.data?.status === "submitted",
    termName: current ? `${current.term_name}, ${current.session_name}` : null,
  };
}

// The subject teacher's view: submitted attendance for this arm, read-only
async function loadReadOnly(supabase: Supabase, classId: string, arm: string | null): Promise<AttendanceView> {
  const term = await supabase.rpc("current_attendance_term", { p_class: classId, p_arm: arm });
  if (term.error) return { error: "Could not load attendance." };

  const current = (term.data ?? [])[0] as { term_id: string; term_name: string; session_name: string } | undefined;
  if (!current) return { mode: "read-only", termName: null, rows: [] };

  const summary = await supabase.rpc("attendance_student_summary", { p_class: classId, p_arm: arm, p_term: current.term_id });
  if (summary.error) return { error: "Could not load attendance." };

  return {
    mode: "read-only",
    termName: `${current.term_name}, ${current.session_name}`,
    rows: (summary.data ?? []) as SummaryRow[],
  };
}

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

  const attendance = asClassTeacher
    ? await loadRollCall(supabase, id, arm, todayInSchool())
    : await loadReadOnly(supabase, id, arm);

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
        {"error" in attendance ? (
          <p className="text-sm text-rose-600">{attendance.error}</p>
        ) : attendance.mode === "roll-call" ? (
          attendance.termName ? (
            <RollCall
              classId={id}
              armId={arm}
              students={attendance.students}
              initial={attendance.initial}
              submitted={attendance.submitted}
              termName={attendance.termName}
            />
          ) : (
            <p className="text-sm text-slate-500">There is no active term yet. Ask the school administrator to start the term first.</p>
          )
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">
              {attendance.termName ? `Read-only. Submitted attendance for ${attendance.termName}.` : "There is no active term yet."}
            </p>
            {attendance.termName && attendance.rows.length === 0 && (
              <p className="text-sm text-slate-500">No submitted attendance for this term yet.</p>
            )}
            {attendance.rows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Student</th>
                      <th className="py-2 pr-3 font-medium">Present</th>
                      <th className="py-2 pr-3 font-medium">Absent</th>
                      <th className="py-2 pr-3 font-medium">Late</th>
                      <th className="py-2 pr-3 font-medium">Excused</th>
                      <th className="py-2 pr-3 font-medium">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendance.rows.map((r) => (
                      <tr key={r.student_id}>
                        <td className="py-2 pr-3 font-medium text-slate-900">{r.full_name}</td>
                        <td className="py-2 pr-3">{r.present}</td>
                        <td className="py-2 pr-3">{r.absent}</td>
                        <td className="py-2 pr-3">{r.late}</td>
                        <td className="py-2 pr-3">{r.excused}</td>
                        <td className="py-2 pr-3">{r.attendance_rate === null ? "\u2014" : `${r.attendance_rate}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>
    </TeacherFrame>
  );
}
