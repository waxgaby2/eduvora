"use server";

import { createClient } from "@/app/lib/supabase/server";
import { ATTENDANCE_STATUSES, todayInSchool, type AttendanceStatus } from "@/app/lib/attendance-date";

// Server actions. Each one calls a database function that checks the caller's access itself,
// so these checks are a convenience for clear errors, not the security boundary.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Entry = { student_id: string; status: AttendanceStatus };
type Result = { ok: true; count: number } | { ok: false; error: string };

function validScope(classId: string, armId: string | null): boolean {
  return UUID.test(classId) && (armId === null || UUID.test(armId));
}

function isStatus(value: unknown): value is AttendanceStatus {
  return typeof value === "string" && (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

function parseEntries(input: unknown): Entry[] | null {
  if (!Array.isArray(input)) return null;
  const out: Entry[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return null;
    const { student_id, status } = item as Record<string, unknown>;
    if (typeof student_id !== "string" || !UUID.test(student_id)) return null;
    if (!isStatus(status)) return null;
    out.push({ student_id, status });
  }
  return out;
}

export async function saveAttendanceDraft(classId: string, armId: string | null, entries: unknown): Promise<Result> {
  if (!validScope(classId, armId)) return { ok: false, error: "This class could not be found." };
  const parsed = parseEntries(entries);
  if (!parsed || parsed.length === 0) return { ok: false, error: "Mark at least one student before saving." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_attendance", {
    p_class: classId,
    p_arm: armId,
    p_date: todayInSchool(),
    p_entries: parsed,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, count: Number(data) };
}

export async function submitAttendance(classId: string, armId: string | null): Promise<Result> {
  if (!validScope(classId, armId)) return { ok: false, error: "This class could not be found." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_attendance", {
    p_class: classId,
    p_arm: armId,
    p_date: todayInSchool(),
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, count: Number(data) };
}

// Admin only. The database checks the role, that the day is submitted, and the reason length.
export async function correctAttendance(recordId: string, status: AttendanceStatus, reason: string): Promise<Result> {
  if (!UUID.test(recordId) || !isStatus(status)) return { ok: false, error: "This record could not be found." };
  const trimmed = reason.trim();
  if (trimmed.length < 5) return { ok: false, error: "Please give a reason of at least 5 characters." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_attendance", {
    p_record: recordId,
    p_status: status,
    p_reason: trimmed,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, count: 1 };
}
