"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/app/lib/supabase/server";

const fail = (error: string) => ({ success: false as const, error });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function requireSchool() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: school, error } = await supabase
    .from("schools")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !school) return null;
  return { supabase, schoolId: school.id };
}

function refresh() {
  revalidatePath("/dashboard/academic-sessions", "layout");
  revalidatePath("/dashboard");
}

function cleanText(value: unknown, min: number, max: number) {
  const result = String(value ?? "").replace(/\s+/g, " ").trim();
  return result.length >= min && result.length <= max ? result : null;
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validOptionalDate(value: unknown): value is string | null {
  return value === null || value === "" || validDate(value);
}

function dateArg(value: string | null | undefined) {
  return value ? value : null;
}

function validDateRange(start: string | null | undefined, end: string | null | undefined) {
  return !start || !end || end >= start;
}

function databaseError(error: { code?: string; message?: string }, fallback: string) {
  if (error.code === "23505") return "A session or term with that name or number already exists.";
  if (error.code === "42501") return "You are not allowed to perform this action.";
  if (error.code === "P0002") return "The session or term could not be found.";
  if (error.code === "55000" || error.code === "23514") return error.message || fallback;
  console.error("Academic session action failed", error);
  return fallback;
}

export async function createAcademicSession(input: {
  name: string;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
}) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to manage academic sessions.");

    const name = cleanText(input.name, 4, 30);
    if (!name) return fail("Enter an academic session name between 4 and 30 characters.");
    if (!validOptionalDate(input.plannedStartDate ?? null) || !validOptionalDate(input.plannedEndDate ?? null)) {
      return fail("Enter valid planned dates.");
    }
    if (!validDateRange(input.plannedStartDate, input.plannedEndDate)) {
      return fail("The planned end date cannot be before the start date.");
    }

    const { data, error } = await ctx.supabase.rpc("create_academic_session", {
      p_name: name,
      p_planned_start_date: dateArg(input.plannedStartDate),
      p_planned_end_date: dateArg(input.plannedEndDate),
    });
    if (error) return fail(databaseError(error, "Could not create the academic session."));
    refresh();
    return { success: true as const, sessionId: data as string };
  } catch (error) {
    console.error("createAcademicSession failed", error);
    return fail("Could not create the academic session. Please try again.");
  }
}

export async function updateAcademicSession(input: {
  sessionId: string;
  name: string;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
}) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to manage academic sessions.");
    if (!UUID.test(input.sessionId)) return fail("Invalid academic session.");
    const name = cleanText(input.name, 4, 30);
    if (!name) return fail("Enter an academic session name between 4 and 30 characters.");
    if (!validOptionalDate(input.plannedStartDate ?? null) || !validOptionalDate(input.plannedEndDate ?? null)) {
      return fail("Enter valid planned dates.");
    }
    if (!validDateRange(input.plannedStartDate, input.plannedEndDate)) {
      return fail("The planned end date cannot be before the start date.");
    }

    const { error } = await ctx.supabase.rpc("update_academic_session", {
      p_session_id: input.sessionId,
      p_name: name,
      p_planned_start_date: dateArg(input.plannedStartDate),
      p_planned_end_date: dateArg(input.plannedEndDate),
    });
    if (error) return fail(databaseError(error, "Could not update the academic session."));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateAcademicSession failed", error);
    return fail("Could not update the academic session. Please try again.");
  }
}

export async function addAcademicTerm(input: {
  sessionId: string;
  name: string;
  termNumber: number;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
}) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to manage academic terms.");
    if (!UUID.test(input.sessionId)) return fail("Invalid academic session.");
    const name = cleanText(input.name, 1, 40);
    if (!name) return fail("Enter a term name between 1 and 40 characters.");
    if (!Number.isInteger(input.termNumber) || input.termNumber < 1 || input.termNumber > 99) {
      return fail("Enter a valid term number.");
    }
    if (!validOptionalDate(input.plannedStartDate ?? null) || !validOptionalDate(input.plannedEndDate ?? null)) {
      return fail("Enter valid planned dates.");
    }
    if (!validDateRange(input.plannedStartDate, input.plannedEndDate)) {
      return fail("The planned end date cannot be before the start date.");
    }

    const { data, error } = await ctx.supabase.rpc("add_academic_term", {
      p_session_id: input.sessionId,
      p_name: name,
      p_term_number: input.termNumber,
      p_planned_start_date: dateArg(input.plannedStartDate),
      p_planned_end_date: dateArg(input.plannedEndDate),
    });
    if (error) return fail(databaseError(error, "Could not add the term."));
    refresh();
    return { success: true as const, termId: data as string };
  } catch (error) {
    console.error("addAcademicTerm failed", error);
    return fail("Could not add the term. Please try again.");
  }
}

export async function updateAcademicTerm(input: {
  termId: string;
  name: string;
  termNumber: number;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
}) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to manage academic terms.");
    if (!UUID.test(input.termId)) return fail("Invalid academic term.");
    const name = cleanText(input.name, 1, 40);
    if (!name) return fail("Enter a term name between 1 and 40 characters.");
    if (!Number.isInteger(input.termNumber) || input.termNumber < 1 || input.termNumber > 99) {
      return fail("Enter a valid term number.");
    }
    if (!validOptionalDate(input.plannedStartDate ?? null) || !validOptionalDate(input.plannedEndDate ?? null)) {
      return fail("Enter valid planned dates.");
    }
    if (!validDateRange(input.plannedStartDate, input.plannedEndDate)) {
      return fail("The planned end date cannot be before the start date.");
    }

    const { error } = await ctx.supabase.rpc("update_academic_term", {
      p_term_id: input.termId,
      p_name: name,
      p_term_number: input.termNumber,
      p_planned_start_date: dateArg(input.plannedStartDate),
      p_planned_end_date: dateArg(input.plannedEndDate),
    });
    if (error) return fail(databaseError(error, "Could not update the term."));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateAcademicTerm failed", error);
    return fail("Could not update the term. Please try again.");
  }
}

export async function deletePlannedAcademicTerm(termId: string) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to manage academic terms.");
    if (!UUID.test(termId)) return fail("Invalid academic term.");

    const { error } = await ctx.supabase.rpc("delete_planned_academic_term", { p_term_id: termId });
    if (error) return fail(databaseError(error, "Could not remove the term."));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("deletePlannedAcademicTerm failed", error);
    return fail("Could not remove the term. Please try again.");
  }
}

async function runTransition(
  functionName:
    | "start_academic_session"
    | "complete_academic_session"
    | "start_academic_term"
    | "end_academic_term",
  id: string,
  label: string,
) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to manage academic sessions.");
    if (!UUID.test(id)) return fail("Invalid session or term.");

    const args = functionName.endsWith("_session")
      ? { p_session_id: id }
      : { p_term_id: id };
    const { error } = await ctx.supabase.rpc(functionName, args);
    if (error) return fail(databaseError(error, label));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error(`${functionName} failed`, error);
    return fail(label);
  }
}

export async function startAcademicSession(sessionId: string) {
  return runTransition("start_academic_session", sessionId, "Could not start the academic session.");
}

export async function completeAcademicSession(sessionId: string) {
  return runTransition("complete_academic_session", sessionId, "Could not complete the academic session.");
}

export async function startAcademicTerm(termId: string) {
  return runTransition("start_academic_term", termId, "Could not start the academic term.");
}

export async function endAcademicTerm(termId: string) {
  return runTransition("end_academic_term", termId, "Could not end the academic term.");
}
