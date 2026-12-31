import Link from "next/link";
import { redirect } from "next/navigation";
import { Award } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { AssessmentStructure } from "@/app/components/dashboard/assessment-grading/assessment-structure";
import { GradingSystem } from "@/app/components/dashboard/assessment-grading/grading-system";
import type { AssessmentCode, GradingLevelInput } from "@/app/lib/assessment/grading";

export const metadata = { title: "Assessment & Grading" };

type TermConfig = {
  assessment: {
    version: number;
    locked: boolean;
    components: { code: AssessmentCode; label: string; max_score: number }[];
  } | null;
  grading: {
    version: number;
    locked: boolean;
    levels: GradingLevelInput[];
  } | null;
};

async function TermSettings({ termId, termName }: { termId: string; termName: string }) {
  const supabase = await createClient();

  const { error: ensureError } = await supabase.rpc("ensure_term_config", { p_term: termId });
  if (ensureError) throw new Error("Could not open assessment settings.");

  const { data, error } = await supabase.rpc("get_term_config", { p_term: termId });
  if (error) throw new Error("Could not load assessment settings.");

  const config = data as TermConfig;
  if (!config.assessment || !config.grading) throw new Error("Assessment settings are incomplete.");

  const locked = config.assessment.locked || config.grading.locked;

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">
        Settings for <span className="font-semibold text-slate-800">{termName}</span>. Changes apply to this term only and are saved as a new version, so earlier results keep the structure they were recorded with.
      </p>
      {locked && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Results exist for this term, so its assessment and grading settings are locked.
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AssessmentStructure
          key={`assessment-${config.assessment.version}`}
          termId={termId}
          components={config.assessment.components}
          locked={locked}
        />
        <GradingSystem
          key={`grading-${config.grading.version}`}
          termId={termId}
          levels={config.grading.levels}
          locked={locked}
        />
      </div>
    </div>
  );
}

export default async function AssessmentGradingPage() {
  const school = await getSchool();
  if (!school) redirect("/no-access");

  const supabase = await createClient();
  const { data: term, error } = await supabase
    .from("academic_terms")
    .select("id,name")
    .eq("school_id", school.id)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error("Could not load the active term.");

  return (
    <div className="space-y-6 sm:space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand)]">Academic setup</p>
        <h1 className="mt-1 flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          <Award size={28} aria-hidden className="text-[var(--brand)]" /> Assessment &amp; Grading
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
          Choose how each term is scored and how total scores become grades. Ekomee's defaults are ready to use; change them only if your school does things differently.
        </p>
      </header>

      {term ? (
        <TermSettings termId={term.id} termName={term.name} />
      ) : (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <h2 className="text-lg font-bold text-slate-900">No active term</h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
            Assessment and grading settings apply to the active term. Start a term first, then come back here.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href="/dashboard/academic-sessions" className="rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">
              Go to academic sessions
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
