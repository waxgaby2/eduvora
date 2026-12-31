"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Field, inputClass } from "@/app/components/dashboard/field";
import { saveAssessmentConfig } from "@/app/actions/assessment-grading/manage-assessment";
import {
  ASSESSMENT_TOTAL,
  assessmentTotal,
  validateAssessment,
  type AssessmentCode,
  type AssessmentComponentInput,
} from "@/app/lib/assessment/grading";

type Props = {
  termId: string;
  components: { code: AssessmentCode; label: string; max_score: number }[];
  locked: boolean;
};

const primary =
  "inline-flex items-center justify-center rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export function AssessmentStructure({ termId, components, locked }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(components.map((c) => [c.code, String(c.max_score)])),
  );

  // Blank or non-numeric input becomes NaN so validation reports it instead of treating it as 0.
  const parsed: AssessmentComponentInput[] = components.map((c) => ({
    code: c.code,
    max_score: values[c.code].trim() === "" ? Number.NaN : Number(values[c.code]),
  }));
  const total = assessmentTotal(parsed);
  const problem = validateAssessment(parsed);
  const totalMatches = total === ASSESSMENT_TOTAL;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (pending || locked || problem) return;
    setPending(true);
    try {
      const result = await saveAssessmentConfig({ termId, components: parsed });
      if (!result.success) return void toast.error(result.error);
      toast.success("Assessment structure saved");
      router.refresh();
    } catch {
      toast.error("Could not save the assessment structure.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="assessment-structure-heading" className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 id="assessment-structure-heading" className="text-lg font-bold text-slate-950">Assessment structure</h2>
        <p className="mt-1 text-sm text-slate-500">Set the maximum score for each assessment. The three add up to {ASSESSMENT_TOTAL}.</p>
      </div>

      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={pending || locked} className="space-y-4">
          {components.map((c) => (
            <Field key={c.code} label={c.label} required>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                step={1}
                required
                value={values[c.code]}
                onChange={(e) => setValues((prev) => ({ ...prev, [c.code]: e.target.value }))}
                className={inputClass}
                aria-describedby={`${c.code}-max`}
              />
              <span id={`${c.code}-max`} className="mt-1 block text-xs text-slate-400">Maximum obtainable score</span>
            </Field>
          ))}

          <div
            className={`flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold ${
              totalMatches ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
            }`}
            role="status"
          >
            <span>Total maximum score</span>
            <span className="text-base">{Number.isFinite(total) ? total : 0} / {ASSESSMENT_TOTAL}</span>
          </div>

          {problem && <p className="text-sm text-red-600">{problem}</p>}
          {locked && <p className="text-sm text-slate-500">These settings are locked because results exist for this term.</p>}

          <div className="flex justify-end">
            <button type="submit" className={primary} disabled={pending || locked || Boolean(problem)}>
              {pending ? "Saving..." : "Save assessment structure"}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
