import { requirePortal } from "@/app/lib/db/role";
import { createClient } from "@/app/lib/supabase/server";
import { StudentFrame } from "@/app/components/portal/frames";
import { Card } from "@/app/components/portal/ui";
import { STATUS_LABEL, type AttendanceStatus } from "@/app/lib/attendance-date";

export const metadata = { title: "My Attendance" };

type Row = { status: AttendanceStatus; attendance_date: string };

// Only submitted days are returned: the database's RLS hides drafts and other students' records
export default async function StudentAttendancePage() {
  await requirePortal("student");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_records")
    .select("status, attendance_date")
    .order("attendance_date", { ascending: false });
  if (error) throw new Error("Could not load your attendance.");

  const rows = (data ?? []) as Row[];
  const total = (status: AttendanceStatus) => rows.filter((r) => r.status === status).length;
  const present = total("present");
  const late = total("late");
  const absent = total("absent");
  const excused = total("excused");
  const marked = present + late + absent;
  const rate = marked === 0 ? null : Math.round(((present + late) / marked) * 1000) / 10;

  return (
    <StudentFrame>
      <h1 className="text-2xl font-bold">My Attendance</h1>

      <Card title="Summary">
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500">No submitted attendance yet.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div><dt className="text-xs uppercase tracking-wide text-slate-400">Present</dt><dd className="mt-1 text-lg font-semibold">{present}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-slate-400">Late</dt><dd className="mt-1 text-lg font-semibold">{late}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-slate-400">Absent</dt><dd className="mt-1 text-lg font-semibold">{absent}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-slate-400">Excused</dt><dd className="mt-1 text-lg font-semibold">{excused}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-slate-400">Rate</dt><dd className="mt-1 text-lg font-semibold">{rate === null ? "\u2014" : `${rate}%`}</dd></div>
          </dl>
        )}
        {rows.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">Covers all submitted days so far, across terms. Late counts towards attendance; excused days do not count against you.</p>
        )}
      </Card>

      <Card title="Recent days">
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing to show yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.slice(0, 60).map((r) => (
              <li key={r.attendance_date} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-sm text-slate-700">{r.attendance_date}</span>
                <span className="text-sm font-medium text-slate-900">{STATUS_LABEL[r.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </StudentFrame>
  );
}
