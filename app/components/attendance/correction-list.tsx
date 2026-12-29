"use client";

import { useState, useTransition } from "react";
import { correctAttendance } from "@/app/actions/attendance";
import { ATTENDANCE_STATUSES, STATUS_LABEL, type AttendanceStatus } from "@/app/lib/attendance-date";

export type CorrectionNote = { by: string; at: string; from: AttendanceStatus; to: AttendanceStatus; reason: string };
export type ReviewRecord = {
  id: string;
  full_name: string;
  admission_no: string;
  status: AttendanceStatus;
  correction?: CorrectionNote | null;
};

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(iso));
}

function CorrectionRow({ record }: { record: ReviewRecord }) {
  const [stored, setStored] = useState<AttendanceStatus>(record.status);
  const [choice, setChoice] = useState<AttendanceStatus>(record.status);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState<CorrectionNote | null>(record.correction ?? null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    if (choice === stored) {
      setNotice({ ok: false, text: "Choose a different status to make a correction." });
      return;
    }
    startTransition(async () => {
      const result = await correctAttendance(record.id, choice, reason);
      if (result.ok) {
        setNote({ by: "You", at: new Date().toISOString(), from: stored, to: choice, reason: reason.trim() });
        setStored(choice);
        setReason("");
        setNotice({ ok: true, text: "Correction saved and logged." });
      } else {
        setNotice({ ok: false, text: result.error });
      }
    });
  }

  return (
    <li className="space-y-3 py-4">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate font-medium text-slate-900">{record.full_name}</span>
        <span className="shrink-0 font-mono text-xs text-slate-500">{record.admission_no}</span>
      </div>
      <p className="text-sm text-slate-500">Currently: {STATUS_LABEL[stored]}</p>

      {note && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Corrected by {note.by} on {formatWhen(note.at)}: {STATUS_LABEL[note.from]} to {STATUS_LABEL[note.to]}. Reason: {note.reason}
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label={`New status for ${record.full_name}`}>
        {ATTENDANCE_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            disabled={pending}
            aria-pressed={choice === st}
            onClick={() => setChoice(st)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${
              choice === st
                ? "bg-[var(--brand,#4338ca)] text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {STATUS_LABEL[st]}
          </button>
        ))}
      </div>
      <label className="block text-sm text-slate-600">
        Reason for the correction
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={pending}
          maxLength={300}
          placeholder="For example: confirmed on the register"
          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
        />
      </label>
      {notice && (
        <p role="status" className={`text-sm ${notice.ok ? "text-emerald-700" : "text-rose-600"}`}>
          {notice.text}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="rounded-xl bg-[var(--brand,#4338ca)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Saving..." : "Save correction"}
      </button>
    </li>
  );
}

export function CorrectionList({ records }: { records: ReviewRecord[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {records.map((record) => (
        <CorrectionRow key={record.id} record={record} />
      ))}
    </ul>
  );
}
