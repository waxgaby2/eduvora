"use client";

import { useState, useTransition } from "react";
import { saveAttendanceDraft, submitAttendance } from "@/app/actions/attendance";
import { ATTENDANCE_STATUSES, STATUS_LABEL, type AttendanceStatus } from "@/app/lib/attendance-date";

export type RosterRow = { student_id: string; admission_no: string; full_name: string };

type Notice = { kind: "ok" | "error"; text: string };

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
  const [locked, setLocked] = useState(submitted);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, startTransition] = useTransition();

  const unmarked = students.filter((s) => !marks[s.student_id]).length;
  const counts = Object.fromEntries(
    ATTENDANCE_STATUSES.map((st) => [st, students.filter((s) => marks[s.student_id] === st).length]),
  );

  function entries() {
    return students.flatMap((s) => {
      const status = marks[s.student_id];
      return status ? [{ student_id: s.student_id, status }] : [];
    });
  }

  function mark(studentId: string, status: AttendanceStatus) {
    setMarks((current) => ({ ...current, [studentId]: status }));
  }

  function saveDraft() {
    startTransition(async () => {
      const result = await saveAttendanceDraft(classId, armId, entries());
      setNotice(
        result.ok
          ? { kind: "ok", text: `Draft saved for ${result.count} student(s). Only you can see it until you submit.` }
          : { kind: "error", text: result.error },
      );
    });
  }

  function submit() {
    if (unmarked > 0) {
      setNotice({ kind: "error", text: `${unmarked} student(s) still need a status.` });
      return;
    }
    if (!window.confirm("Submit today's attendance? After you submit, only the school administrator can change it.")) return;

    startTransition(async () => {
      // Save the latest marks first, so what the school sees matches the screen
      const saved = await saveAttendanceDraft(classId, armId, entries());
      if (!saved.ok) {
        setNotice({ kind: "error", text: saved.error });
        return;
      }
      const result = await submitAttendance(classId, armId);
      if (result.ok) {
        setLocked(true);
        setNotice({ kind: "ok", text: "Attendance submitted. It is now visible to the school." });
      } else {
        setNotice({ kind: "error", text: result.error });
      }
    });
  }

  if (students.length === 0) {
    return <p className="text-sm text-slate-500">There are no active students in this arm yet.</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        {termName} · {locked ? "Submitted" : "Draft, only you can see this"}
      </p>

      <ul className="divide-y divide-slate-100">
        {students.map((s) => (
          <li key={s.student_id} className="space-y-2 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate font-medium text-slate-900">{s.full_name}</span>
              <span className="shrink-0 font-mono text-xs text-slate-500">{s.admission_no}</span>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={`Attendance for ${s.full_name}`}>
              {ATTENDANCE_STATUSES.map((st) => {
                const active = marks[s.student_id] === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={locked || pending}
                    aria-pressed={active}
                    onClick={() => mark(s.student_id, st)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${
                      active
                        ? "bg-[var(--brand,#4338ca)] text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {STATUS_LABEL[st]}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      <p className="text-sm text-slate-600">
        {ATTENDANCE_STATUSES.map((st) => `${STATUS_LABEL[st]} ${counts[st]}`).join(" · ")} · Unmarked {unmarked}
      </p>

      {notice && (
        <p role="status" className={`text-sm ${notice.kind === "ok" ? "text-emerald-700" : "text-rose-600"}`}>
          {notice.text}
        </p>
      )}

      {!locked && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={saveDraft}
            disabled={pending}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {pending ? "Saving..." : "Save draft"}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="rounded-xl bg-[var(--brand,#4338ca)] px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            Submit attendance
          </button>
        </div>
      )}
    </div>
  );
}
