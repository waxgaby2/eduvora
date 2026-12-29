"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ActionDialog, primaryButton } from "@/app/components/dashboard/action-dialog";
import { saveAttendanceDraft, submitAttendance } from "@/app/actions/attendance";
import { ATTENDANCE_STATUSES, STATUS_LABEL, type AttendanceStatus } from "@/app/lib/attendance-date";

export type RosterRow = { student_id: string; admission_no: string; full_name: string };

export function RollCall({
  classId,
  armId,
  students,
  initial,
  submitted,
  termName,
}: {
  classId: string;
  armId: string | null;
  students: RosterRow[];
  initial: Record<string, AttendanceStatus>;
  submitted: boolean;
  termName: string;
}) {
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>(initial);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();

  // Read from the server, so a successful submit (followed by a refresh) locks the screen
  const locked = submitted;
  const unmarked = students.filter((s) => !marks[s.student_id]).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => s.full_name.toLowerCase().includes(q) || s.admission_no.toLowerCase().includes(q));
  }, [students, query]);

  function entries() {
    return students.flatMap((s) => {
      const status = marks[s.student_id];
      return status ? [{ student_id: s.student_id, status }] : [];
    });
  }

  function mark(studentId: string, status: AttendanceStatus) {
    setMarks((current) => ({ ...current, [studentId]: status }));
  }

  // Only fills students who have no status yet, so nothing already marked is overwritten
  function markRemainingPresent() {
    setMarks((current) => {
      const next = { ...current };
      for (const s of students) if (!next[s.student_id]) next[s.student_id] = "present";
      return next;
    });
  }

  function saveDraft() {
    startTransition(async () => {
      const result = await saveAttendanceDraft(classId, armId, entries());
      if (result.ok) toast.success(`Draft saved for ${result.count} student(s). Only you can see it until you submit.`);
      else toast.error(result.error);
    });
  }

  // Used by the submit dialog. It saves the latest marks first, so what the school sees matches the screen.
  async function submitNow() {
    if (unmarked > 0) return { success: false, error: `${unmarked} student(s) still need a status.` };
    const saved = await saveAttendanceDraft(classId, armId, entries());
    if (!saved.ok) return { success: false, error: saved.error };
    const result = await submitAttendance(classId, armId);
    return result.ok
      ? { success: true, message: "Attendance submitted. It is now visible to the school." }
      : { success: false, error: result.error };
  }

  if (students.length === 0) {
    return <p className="text-sm text-slate-500">There are no active students in this arm yet.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-slate-500">{termName}</span>
        <span className={`shrink-0 font-medium ${locked ? "text-emerald-700" : "text-slate-600"}`}>
          {locked ? "Submitted" : `${students.length - unmarked} of ${students.length} marked`}
        </span>
      </div>

      {!locked && (
        <div className="flex gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or admission no."
            aria-label="Search students"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand,#4338ca)] focus:ring-2 focus:ring-[var(--brand-soft,#c7d2fe)]"
          />
          {unmarked > 0 && (
            <button
              type="button"
              onClick={markRemainingPresent}
              disabled={pending}
              className="shrink-0 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
            >
              Mark rest present
            </button>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No student matches “{query}”.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {visible.map((s) => (
            <li key={s.student_id} className="py-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{s.full_name}</p>
                  <p className="truncate font-mono text-xs text-slate-500">{s.admission_no}</p>
                </div>
                <div role="group" aria-label={`Attendance for ${s.full_name}`} className="grid shrink-0 grid-cols-4 gap-1.5 sm:flex sm:gap-2">
                  {ATTENDANCE_STATUSES.map((st) => {
                    const active = marks[s.student_id] === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={locked || pending}
                        aria-pressed={active}
                        onClick={() => mark(s.student_id, st)}
                        className={`cursor-pointer rounded-lg px-1.5 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 sm:px-3 sm:text-sm ${
                          active
                            ? "bg-[var(--brand,#4338ca)] text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {STATUS_LABEL[st]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!locked && (
        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:pt-2 sm:justify-end">
          <button
            type="button"
            onClick={saveDraft}
            disabled={pending}
            className="flex-1 cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:flex-none"
          >
            {pending ? "Saving..." : "Save draft"}
          </button>
          <ActionDialog
            trigger="Submit attendance"
            triggerClass={`${primaryButton} flex-1 py-2.5 text-sm sm:flex-none`}
            title="Submit today's attendance?"
            description="Once submitted, the school can see this attendance. Only the school administrator can change it after that."
            submitLabel="Submit attendance"
            successMessage="Attendance submitted."
            canSubmit={unmarked === 0}
            onSubmit={submitNow}
          />
        </div>
      )}
    </div>
  );
}
