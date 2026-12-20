"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, inputClass } from "../field";
import { ClassSelect } from "../classselect";
import { createClass, createSubject } from "@/app/actions/subjects/manage-subjects";
import { LEVELS, STREAM_SUGGESTIONS, buildClassName } from "@/app/lib/classes";

const plainInput = inputClass.replace("mt-1.5 ", "");
const primary =
  "flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[var(--brand,#4338ca)] px-5 py-3 font-medium text-white shadow-[0_8px_20px_var(--brand-shadow,rgba(67,56,202,0.28))] transition hover:bg-[var(--brand-dark,#3730a3)]";
const submit =
  "flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--brand,#4338ca)] py-3 font-medium text-white hover:bg-[var(--brand-dark,#3730a3)] disabled:cursor-not-allowed disabled:opacity-50";
const spinner = <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />;

export function AddSubjectButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = await createSubject({ name });
      if (!result.success) return void toast.error(result.error);
      toast.success("Subject added");
      setName("");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={primary}>
        <Plus size={18} aria-hidden /> Add Subject
      </button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Add subject</DialogTitle>
            <DialogDescription>Add it once, then offer it in as many classes as you need.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-5">
            <fieldset disabled={pending} className="space-y-5">
              <Field label="Subject name" required>
                <input required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={plainInput} placeholder="e.g. Mathematics" />
              </Field>
              <button type="submit" className={submit}>{pending && spinner}{pending ? "Adding..." : "Add subject"}</button>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AddClassButton() {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState("");
  const [stream, setStream] = useState("");
  const [name, setName] = useState("");
  const [edited, setEdited] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  // The display name follows the level and stream until it is typed over
  const pick = (nextLevel: string, nextStream: string) => {
    setLevel(nextLevel);
    setStream(nextStream);
    if (!edited) setName(buildClassName(nextLevel, nextStream));
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!level) return void toast.error("Choose an academic level.");
    setPending(true);
    try {
      const result = await createClass({ level, stream, displayName: name });
      if (!result.success) return void toast.error(result.error);
      toast.success("Class added");
      setLevel("");
      setStream("");
      setName("");
      setEdited(false);
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={primary}>
        <Plus size={18} aria-hidden /> Add Class
      </button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Add class</DialogTitle>
            <DialogDescription>Streams such as Science or Arts are optional. Name your classes however your school does.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit}>
            <fieldset disabled={pending} className="min-w-0 space-y-5">
              <Field label="Academic level" required>
                <ClassSelect value={level} onChange={(value) => pick(value, stream)} classes={LEVELS} placeholder="Select level" />
              </Field>
              <Field label="Stream or arm (optional)">
                <input list="stream-suggestions" maxLength={30} value={stream} onChange={(e) => pick(level, e.target.value)} className={plainInput} placeholder="e.g. Science" />
                <datalist id="stream-suggestions">
                  {STREAM_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
                </datalist>
              </Field>
              <Field label="Display name" required>
                <input required minLength={2} maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setEdited(true); }} className={plainInput} placeholder="e.g. SS1 Science" />
              </Field>
              <button type="submit" className={submit}>{pending && spinner}{pending ? "Adding..." : "Add class"}</button>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
