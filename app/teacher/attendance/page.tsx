import Link from "next/link";
import { requirePortal } from "@/app/lib/db/role";
import { createClient } from "@/app/lib/supabase/server";
import { TeacherFrame } from "@/app/components/portal/frames";
import { Card } from "@/app/components/portal/ui";
import { todayInSchool } from "@/app/lib/attendance-date";

export const metadata = { title: "Attendance" };

type Looked = { class_id: string; arm_id: string | null; class_name: string };
type Teaching = { class_id: string; arm_id: string | null; class_name: string };
type Day = { class_id: string; arm_id: string | null; status: "draft" | "submitted" };
type Row = { class_id: string; arm_id: string | null; class_name: string; role: "class-teacher" | "subject" };

const key = (classId: string, armId: string | null) => `${classId}:${armId ?? ""}`;

// Each class or arm the teacher can open, with today's roll call status
export default async function TeacherAttendancePage() {
  await requirePortal("teacher");
  const supabase = await createClient();
  const today = todayInSchool();

  const [mine, teaching, days] = await Promise.all([
    supabase.rpc("my_class_teacher_classes"),
    supabase.rpc("my_teaching"),
    supabase.from("attendance_days").select("class_id, arm_id, status").eq("attendance_date", today),
  ]);
  if (mine.error || teaching.error || days.error) throw new Error("Could not load attendance.");

  const statusOf = new Map(((days.data ?? []) as Day[]).map((d) => [key(d.class_id, d.arm_id), d.status]));

  // Class teacher rows first; a subject row is added only when the same arm is not already listed
  const rows = new Map<string, Row>();
  for (const c of (mine.data ?? []) as Looked[]) {
    rows.set(key(c.class_id, c.arm_id), { class_id: c.class_id, arm_id: c.arm_id, class_name: c.class_name, role: "class-teacher" });
  }
  for (const t of (teaching.data ?? []) as Teaching[]) {
    const k = key(t.class_id, t.arm_id);
    if (!rows.has(k)) rows.set(k, { class_id: t.class_id, arm_id: t.arm_id, class_name: t.class_name, role: "subject" });
  }
  const list = [...rows.values()].sort((a, b) => a.class_name.localeCompare(b.class_name, undefined, { numeric: true }));

  return (
    <TeacherFrame>
      <div>
        <h1 className="text-2xl font-bold">Attendance</h1>
        <p className="mt-1 text-sm text-slate-500">Today, {today}</p>
      </div>

      <Card title="Your classes">
        {list.length === 0 ? (
          <p className="text-sm text-slate-500">You are not assigned to any class yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((row) => {
              const status = statusOf.get(key(row.class_id, row.arm_id));
              const isClassTeacher = row.role === "class-teacher";
              const badge = isClassTeacher
                ? status === "submitted"
                  ? { text: "Submitted", cls: "bg-emerald-50 text-emerald-700" }
                  : status === "draft"
                    ? { text: "Draft", cls: "bg-amber-50 text-amber-800" }
                    : { text: "Not started", cls: "bg-slate-100 text-slate-600" }
                : status === "submitted"
                  ? { text: "Submitted", cls: "bg-emerald-50 text-emerald-700" }
                  : { text: "Not submitted yet", cls: "bg-slate-100 text-slate-600" };
              return (
                <li key={key(row.class_id, row.arm_id)}>
                  <Link
                    href={`/teacher/classes/${row.class_id}${row.arm_id ? `?arm=${row.arm_id}` : ""}`}
                    className="flex items-center justify-between gap-3 py-3 hover:opacity-80"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">{row.class_name}</span>
                      <span className="block text-xs text-slate-500">{isClassTeacher ? "Class teacher" : "Subject teacher, read-only"}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${badge.cls}`}>{badge.text}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </TeacherFrame>
  );
}
