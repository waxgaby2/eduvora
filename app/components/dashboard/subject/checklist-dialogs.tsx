"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setClassSubjects, setSubjectClasses } from "@/app/actions/subjects/manage-subjects";

type Item = { id: string; label: string };
type Result = { success: boolean; error?: string };

function ChecklistDialog({
  trigger,
  triggerClass,
  title,
  description,
  items,
  initial,
  empty,
  onSave,
}: {
  trigger: string;
  triggerClass: string;
  title: string;
  description: string;
  items: Item[];
  initial: string[];
  empty: string;
  onSave: (ids: string[]) => Promise<Result>;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set(initial));
  const [filter, setFilter] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  // A dialog cannot be closed while it is saving, and always opens on the saved state
  function change(next: boolean) {
    if (pending) return;
    if (next) {
      setSelected(new Set(initial));
      setFilter("");
    }
    setOpen(next);
  }

  async function save() {
    if (pending) return;
    setPending(true);
    try {
      const result = await onSave([...selected]);
      if (!result.success) return void toast.error(result.error ?? "Something went wrong.");
      toast.success("Saved");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const shown = items.filter((item) => item.label.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <>
      <button type="button" onClick={() => change(true)} className={triggerClass}>{trigger}</button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{empty}</p>
          ) : (
            <fieldset disabled={pending} className="space-y-3">
              {items.length > 8 && (
                <input aria-label="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500" />
              )}
              <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {shown.map((item) => (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm text-slate-800 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={selected.has(item.id)}
                        onChange={(e) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            return next;
                          })
                        }
                        className="h-4 w-4 accent-[var(--brand,#4338ca)]"
                      />
                      {item.label}
                    </label>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={save} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--brand,#4338ca)] py-3 font-medium text-white hover:bg-[var(--brand-dark,#3730a3)] disabled:opacity-50">
                {pending ? "Saving..." : `Save (${selected.size} selected)`}
              </button>
            </fieldset>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const outline = "cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";
const solid = "cursor-pointer rounded-xl bg-[var(--brand,#4338ca)] px-4 py-2.5 text-sm font-medium text-white shadow-[0_8px_20px_var(--brand-shadow,rgba(67,56,202,0.28))] hover:bg-[var(--brand-dark,#3730a3)]";

export function SubjectClassesButton({ subjectId, subjectName, classes, selected }: { subjectId: string; subjectName: string; classes: Item[]; selected: string[] }) {
  return (
    <ChecklistDialog
      trigger="Manage classes"
      triggerClass={solid}
      title={`Classes offering ${subjectName}`}
      description="Tick every class that takes this subject. Students inherit it from their class."
      items={classes}
      initial={selected}
      empty="Add a class first, then you can offer subjects in it."
      onSave={(classIds) => setSubjectClasses({ subjectId, classIds })}
    />
  );
}

export function ClassSubjectsButton({ classId, className, subjects, selected }: { classId: string; className: string; subjects: Item[]; selected: string[] }) {
  return (
    <ChecklistDialog
      trigger="Edit subjects"
      triggerClass={outline}
      title={`Subjects in ${className}`}
      description="Tick the subjects this class takes."
      items={subjects}
      initial={selected}
      empty="Add a subject first, then you can offer it in this class."
      onSave={(subjectIds) => setClassSubjects({ classId, subjectIds })}
    />
  );
}
