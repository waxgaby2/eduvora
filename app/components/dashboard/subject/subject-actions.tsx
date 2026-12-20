"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, inputClass } from "../field";
import { deleteSubject, renameSubject } from "@/app/actions/subjects/manage-subjects";

const plainInput = inputClass.replace("mt-1.5 ", "");
const outline = "cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export function SubjectActions({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState<"rename" | "delete" | null>(null);
  const [value, setValue] = useState(name);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const router = useRouter();

  function close(next: boolean, which: "rename" | "delete") {
    if (pending) return;
    setProblem(null);
    if (next) setValue(name);
    setOpen(next ? which : null);
  }

  async function handleRename(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = await renameSubject({ id, name: value });
      if (!result.success) return void toast.error(result.error);
      toast.success("Subject renamed");
      setOpen(null);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    if (pending) return;
    setPending(true);
    setProblem(null);
    try {
      const result = await deleteSubject({ id });
      if (!result.success) return void setProblem(result.error);
      toast.success("Subject deleted");
      router.push("/dashboard/subjects");
      router.refresh();
    } catch {
      setProblem("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => close(true, "rename")} className={outline}>Rename</button>
      <button type="button" onClick={() => close(true, "delete")} className="cursor-pointer rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50">Delete</button>

      <Dialog open={open === "rename"} onOpenChange={(next) => close(next, "rename")}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Rename subject</DialogTitle>
            <DialogDescription>Teachers&apos; assignments follow the new name automatically.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRename}>
            <fieldset disabled={pending} className="space-y-5">
              <Field label="Subject name" required>
                <input required minLength={2} maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} className={plainInput} />
              </Field>
              <button type="submit" className="w-full cursor-pointer rounded-xl bg-[var(--brand,#4338ca)] py-3 font-medium text-white hover:bg-[var(--brand-dark,#3730a3)] disabled:opacity-50">
                {pending ? "Saving..." : "Save name"}
              </button>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "delete"} onOpenChange={(next) => close(next, "delete")}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Delete {name}?</DialogTitle>
            <DialogDescription>
              A subject can only be deleted when no class offers it and no teacher teaches it. Nothing is ever removed behind the scenes.
            </DialogDescription>
          </DialogHeader>
          {problem && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{problem}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={pending} onClick={() => close(false, "delete")} className={outline}>Cancel</button>
            <button type="button" disabled={pending} onClick={handleDelete} className="cursor-pointer rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
              {pending ? "Deleting..." : "Delete subject"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
