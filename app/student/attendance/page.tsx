import { requirePortal } from "@/app/lib/db/role";
import { createClient } from "@/app/lib/supabase/server";
import { StudentFrame } from "@/app/components/portal/frames";
import { Card } from "@/app/components/portal/ui";
import { STATUS_LABEL, type AttendanceStatus } from "@/app/lib/attendance-date";

export const metadata = { title: "My Attendance" };

type TermRow = {
  session_id: string;
  session_name: string;
  term_id: string;
  term_name: string;
  term_number: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  days_marked: number;
  attendance_rate: number | null;
};
type DayRecord = { status: AttendanceStatus; attendance_date: string; attendance_days: { term_id: string } | null };
type Totals = { present: number; late: number; absent: number; excused: number };

const EMPTY: Totals = { present: 0, late: 0, absent: 0, excused: 0 };
const add = (a: Totals, b: Totals): Totals => ({
  present: a.present + b.present,
  late: a.late + b.late,
  absent: a.absent + b.absent,
  excused: a.excused + b.excused,
});
// Late counts as attended. Excused days are not counted against the student.
const rateOf = (t: Totals): number | null => {
  const marked = t.present + t.late + t.absent;
  return marked === 0 ? null : Math.round(((t.present + t.late) / marked) * 1000) / 10;
};

function Stats({ totals }: { totals: Totals }) {
  const rate = rateOf(totals);
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
      <div><dt className="text-xs uppercase tracking-wide text-slate-400">Present</dt><dd className="mt-1 font-semibold">{totals.present}</dd></div>
      <div><dt className="text-xs uppercase tracking-wide text-slate-400">Late</dt><dd className="mt-1 font-semibold">{totals.late}</dd></div>
      <div><dt className="text-xs uppercase tracking-wide text-slate-400">Absent</dt><dd className="mt-1 font-semibold">{totals.absent}</dd></div>
      <div><dt className="text-xs uppercase tracking-wide text-slate-400">Excused</dt><dd className="mt-1 font-semibold">{totals.excused}</dd></div>
      <div><dt className="text-xs uppercase tracking-wide text-slate-400">Rate</dt><dd className="mt-1 font-semibold">{rate === null ? "\u2014" : `${rate}%`}</dd></div>
    </dl>
  );
}

// Sessions newest first, then terms in order within each session (the database returns them in this order)
export default async function StudentAttendancePage() {
  await requirePortal("student");
  const supabase = await createClient();
  const [terms, records] = await Promise.all([
    supabase.rpc("my_attendance_by_term"),
    supabase
      .from("attendance_records")
      .select("status, attendance_date, attendance_days(term_id)")
      .order("attendance_date", { ascending: false }),
  ]);
  if (terms.error || records.error) throw new Error("Could not load your attendance.");

  const termRows = (terms.data ?? []) as TermRow[];
  const dayRows = ((records.data ?? []) as unknown as DayRecord[]).flatMap((r) =>
    r.attendance_days ? [{ term_id: r.attendance_days.term_id, status: r.status, attendance_date: r.attendance_date }] : [],
  );
  const daysByTerm = new Map<string, { status: AttendanceStatus; attendance_date: string }[]>();
  for (const d of dayRows) {
    daysByTerm.set(d.term_id, [...(daysByTerm.get(d.term_id) ?? []), d]);
  }

  const sessions = new Map<string, { name: string; terms: TermRow[] }>();
  for (const t of termRows) {
    const entry = sessions.get(t.session_id) ?? { name: t.session_name, terms: [] };
    entry.terms.push(t);
    sessions.set(t.session_id, entry);
  }

  if (sessions.size === 0) {
    return (
      <StudentFrame>
        <h1 className="text-2xl font-bold">My Attendance</h1>
        <Card title="No attendance yet">
          <p className="text-sm text-slate-500">Your attendance will appear here once your teacher submits it.</p>
        </Card>
      </StudentFrame>
    );
  }

  return (
    <StudentFrame>
      <h1 className="text-2xl font-bold">My Attendance</h1>

      {[...sessions.entries()].map(([sessionId, session]) => {
        const sessionTotals = session.terms.reduce<Totals>(
          (acc, t) => add(acc, { present: t.present, late: t.late, absent: t.absent, excused: t.excused }),
          EMPTY,
        );
        return (
          <section key={sessionId} className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{session.name}</h2>
              <p className="text-sm text-slate-500">Session rate {rateOf(sessionTotals) === null ? "\u2014" : `${rateOf(sessionTotals)}%`}</p>
            </div>

            {session.terms.map((t) => {
              const totals: Totals = { present: t.present, late: t.late, absent: t.absent, excused: t.excused };
              const days = daysByTerm.get(t.term_id) ?? [];
              return (
                <Card key={t.term_id} title={t.term_name}>
                  <div className="space-y-4">
                    <Stats totals={totals} />
                    {days.length > 0 && (
                      <details>
                        <summary className="cursor-pointer text-sm font-medium text-slate-600">Show days ({days.length})</summary>
                        <ul className="mt-2 divide-y divide-slate-100">
                          {days.map((d) => (
                            <li key={d.attendance_date} className="flex items-center justify-between gap-3 py-2">
                              <span className="text-sm text-slate-700">{d.attendance_date}</span>
                              <span className="text-sm font-medium text-slate-900">{STATUS_LABEL[d.status]}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                </Card>
              );
            })}
          </section>
        );
      })}

      <p className="text-xs text-slate-500">Rates cover submitted days only. Late counts towards attendance; excused days do not count against you.</p>
    </StudentFrame>
  );
}
