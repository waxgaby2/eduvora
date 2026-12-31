"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/app/lib/supabase/server";
import {
  validateAssessment,
  validateGrading,
  type AssessmentComponentInput,
  type GradingLevelInput,
} from "@/app/lib/assessment/grading";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string) => ({ success: false as const, error });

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
  return { supabase };
}

function refresh() {
  revalidatePath("/dashboard/assessment-grading");
}

// Validation errors raised by the database carry a message written for the user.
function databaseError(error: { code?: string; message?: string }) {
  if (error.code === "22023" || error.code === "55000" || error.code === "42501") {
    return error.message || "The change could not be saved.";
  }
  console.error("Assessment and grading action failed", error);
  return "Could not save the change. Please try again.";
}

export async function saveAssessmentConfig(input: {
  termId: string;
  components: AssessmentComponentInput[];
}) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to change assessment settings.");
    if (!UUID.test(input.termId)) return fail("Invalid academic term.");

    const problem = validateAssessment(input.components);
    if (problem) return fail(problem);

    const { error } = await ctx.supabase.rpc("save_assessment_config", {
      p_term: input.termId,
      p_components: input.components.map((c) => ({ code: c.code, max_score: c.max_score })),
    });
    if (error) return fail(databaseError(error));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("saveAssessmentConfig failed", error);
    return fail("Could not save the assessment structure. Please try again.");
  }
}

export async function saveGradingConfig(input: {
  termId: string;
  levels: GradingLevelInput[];
}) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to change grading settings.");
    if (!UUID.test(input.termId)) return fail("Invalid academic term.");

    const problem = validateGrading(input.levels);
    if (problem) return fail(problem);

    const { error } = await ctx.supabase.rpc("save_grading_config", {
      p_term: input.termId,
      p_levels: input.levels.map((l) => ({
        min_score: l.min_score,
        max_score: l.max_score,
        grade: l.grade.trim(),
        remark: l.remark.trim(),
      })),
    });
    if (error) return fail(databaseError(error));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("saveGradingConfig failed", error);
    return fail("Could not save the grading system. Please try again.");
  }
}

export async function restoreDefaultGrading(termId: string) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to change grading settings.");
    if (!UUID.test(termId)) return fail("Invalid academic term.");

    const { error } = await ctx.supabase.rpc("restore_default_grading", { p_term: termId });
    if (error) return fail(databaseError(error));
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("restoreDefaultGrading failed", error);
    return fail("Could not restore the default grading. Please try again.");
  }
}
