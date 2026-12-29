import { createClient } from "@/app/lib/supabase/server";
import { CorrectionList, type ReviewRecord } from "@/app/components/attendance/correction-list";
import { STATUS_LABEL, todayInSchool, type AttendanceStatus } from "@/app/lib/attendance-date";

export const metadata = { title: "Attendance" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Overview = {
  class_name: string;
  arm_name: string | null;
  days_marked: number;
  students_recorded: number;
  attendance_rate: number | null;
};

// Admin view: the school's submitted attendance for the active term, plus a review of one class and day.
// Only submitted days are visible here. Drafts belong to the class teacher until they submit.
export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; date?: string }>;
}) {
  const { scope, date } = await searchParams;
  const supabase = await createClient();

  const [term, classes, arms] = await Promise.all([
    supabase.from("academic_terms").select("id, name").eq("status", "active").maybeSingle(),
    supabase.from("classes").select("id, class_name").eq("is_active", true),
    supabase.from("class_arms").select("id, class_id, name").eq("is_active", true),
  ]);
  if (term.error || classes.error || arms.error) throw new Error("Could not load attendance.");

  const classRows = (classes.data ?? []).sort((a, b) => a.class_name.localeCompare(b.class_name, undefined, { numeric: true }));
  const armRows = arms.data ?? [];

  // One option per class, or one per arm when the class has arms
  const options = classRows.flatMap((c) => {
    const classArms = armRows.filter((a) => a.class_id === c.id).sort((a, b) => a.name.localeCompare(b.name));
    if (classArms.length === 0) return [{ value: `${c.id}:`, label: c.class_name }];
    return classArms.map((a) => ({ value: `${c.id}:${a.id}`, label: `${c.class_name} ${a.name}` }));
  });

  let overview: Overview[] = [];
  if (term.data) {
    const result = await supabase.rpc("attendance_school_overview", { p_term: term.data.id });
    if (result.error) throw new Error("Could not load the attendance overview.");
    overview = (result.data ?? []) as Overview[];
  }

  // Review one class and day
  const [classId, armId = ""] = (scope ?? "").split(":");
  const day = date && DAY.test(date) ? date : todayInSchool();
  const scopeValid = !!scope && UUID.test(classId) && (armId === "" || UUID.test(armId));
  let records: ReviewRecord[] | null = null;
  if (scopeValid) {
    let query = supabase
      .from("attendance_records")
      .select("id, status, students(full_name, student_id)")
      .eq("class_id", classId)
      .eq("attendance_date", day);
    query = armId ? query.eq("arm_id", armId) : query.is("arm_id", null);
    const result = await query;
    if (result.error) throw new Error("Could not load these records.");
    records = (result.data ?? []).map((r) => {
      const student = r.students as unknown as { full_name: string; student_id: string } | null;
      return {
        id: r.id,
        full_name: student?.full_name ?? "Unknown student",
        admission_no: student?.student_id ?? "",
        status: r.status as AttendanceStatus,
      };
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Attendance</h1>
        <p className="mt-1 text-sm text-slate-500">
          {term.data ? `Submitted attendance for ${term.data.name}.` : "There is no active term. Start a term to see attendance."}
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Overview</h2>
        {overview.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No submitted attendance for this term yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">Class</th>
                  <th className="py-2 pr-3 font-medium">Arm</th>
                  <th className="py-2 pr-3 font-medium">Days submitted</th>
                  <th className="py-2 pr-3 font-medium">Students</th>
                  <th className="py-2 pr-3 font-medium">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.map((o) => (
                  <tr key={`${o.class_name}:${o.arm_name ?? ""}`}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{o.class_name}</td>
                    <td className="py-2 pr-3">{o.arm_name ?? "\u2014"}</td>
                    <td className="py-2 pr-3">{o.days_marked}</td>
                    <td className="py-2 pr-3">{o.students_recorded}</td>
                    <td className="py-2 pr-3">{o.attendance_rate === null ? "\u2014" : `${o.attendance_rate}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Review and correct a day</h2>
        <form method="get" className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block text-sm text-slate-600">
            Class
            <select name="scope" defaultValue={scope ?? ""} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900">
              <option value="" disabled>Choose a class</option>
              {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-slate-600">
            Date
            <input type="date" name="date" defaultValue={day} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900" />
          </label>
          <button type="submit" className="rounded-xl bg-[var(--brand,#4338ca)] px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            Show
          </button>
        </form>

        {scope && !scopeValid && <p className="mt-4 text-sm text-rose-600">Choose a valid class.</p>}

        {records !== null && (
          records.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Nothing has been submitted for this class on {day} yet.</p>
          ) : (
            <div className="mt-4">
              <p className="mb-2 text-sm text-slate-500">
                {records.length} record(s) on {day}. Current statuses: {records.map((r) => STATUS_LABEL[r.status]).join(", ")}
              </p>
              <CorrectionList records={records} />
            </div>
          )
        )}
      </section>
    </div>
  );
}
