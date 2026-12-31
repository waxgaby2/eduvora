"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ActionDialog } from "@/app/components/dashboard/action-dialog";
import { inputClass } from "@/app/components/dashboard/field";
import { restoreDefaultGrading, saveGradingConfig } from "@/app/actions/assessment-grading/manage-assessment";
import { validateGrading, type GradingLevelInput } from "@/app/lib/assessment/grading";

type Row = { min: string; max: string; grade: string; remark: string };

type Props = {
  termId: string;
  levels: GradingLevelInput[];
  locked: boolean;
};

const primary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const toRow = (level: GradingLevelInput): Row => ({
  min: String(level.min_score),
  max: String(level.max_score),
  grade: level.grade,
  remark: level.remark,
});

// Blank input becomes NaN so validation reports it instead of treating it as 0.
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

export function GradingSystem({ termId, levels, locked }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [rows, setRows] = useState<Row[]>(() => levels.map(toRow));

  const parsed: GradingLevelInput[] = rows.map((r) => ({
    min_score: toNumber(r.min),
    max_score: toNumber(r.max),
    grade: r.grade,
    remark: r.remark,
  }));
  const problem = validateGrading(parsed);

  function updateRow(index: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    setRows((prev) => [...prev, { min: "", max: "", grade: "", remark: "" }]);
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (pending || locked || problem) return;
    setPending(true);
    try {
      const result = await saveGradingConfig({ termId, levels: parsed });
      if (!result.success) return void toast.error(result.error);
      toast.success("Grading system saved");
      router.refresh();
    } catch {
      toast.error("Could not save the grading system.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="grading-system-heading" className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="grading-system-heading" className="text-lg font-bold text-slate-950">Grading system</h2>
          <p className="mt-1 text-sm text-slate-500">Ranges must cover 0 to 100 with no gaps or overlaps.</p>
        </div>
        {!locked && (
          <ActionDialog
            trigger={<>Restore defaults</>}
            triggerClass={secondary}
            title="Restore default grading"
            description="Replace the grading system with Ekomee's default A to F grades? The current version stays in the record for this term."
            submitLabel="Restore defaults"
            successMessage="Default grading restored"
            danger
            onSubmit={async () => {
              const result = await restoreDefaultGrading(termId);
              if (result.success) router.refresh();
              return result;
            }}
          />
        )}
      </div>

      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={pending || locked} className="space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-3 py-2.5">Minimum</th>
                  <th scope="col" className="px-3 py-2.5">Maximum</th>
                  <th scope="col" className="px-3 py-2.5">Grade</th>
                  <th scope="col" className="px-3 py-2.5">Remark</th>
                  <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => (
                  <tr key={index}>
                    <td className="px-3 py-2">
                      <input type="number" inputMode="numeric" min={0} max={100} step={1} aria-label={`Row ${index + 1} minimum score`}
                        value={row.min} onChange={(e) => updateRow(index, { min: e.target.value })} className={inputClass} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" inputMode="numeric" min={0} max={100} step={1} aria-label={`Row ${index + 1} maximum score`}
                        value={row.max} onChange={(e) => updateRow(index, { max: e.target.value })} className={inputClass} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="text" maxLength={10} aria-label={`Row ${index + 1} grade`}
                        value={row.grade} onChange={(e) => updateRow(index, { grade: e.target.value })} className={inputClass} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="text" maxLength={60} aria-label={`Row ${index + 1} remark`}
                        value={row.remark} onChange={(e) => updateRow(index, { remark: e.target.value })} className={inputClass} />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={() => removeRow(index)} aria-label={`Remove row ${index + 1}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        disabled={rows.length <= 1}>
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {problem && <p className="text-sm text-red-600">{problem}</p>}
          {locked && <p className="text-sm text-slate-500">These settings are locked because results exist for this term.</p>}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
            <button type="button" onClick={addRow} className={secondary}>
              <Plus size={15} aria-hidden /> Add grade
            </button>
            <button type="submit" className={primary} disabled={pending || locked || Boolean(problem)}>
              {pending ? "Saving..." : "Save grading system"}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
