"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// A result may carry its own success message, for actions whose outcome needs more detail
type Result = { success: boolean; error?: string; message?: string };

// One dialog with a form, a pending state and toasts, used for the many small class actions
export function ActionDialog({
  trigger,
  triggerClass,
  title,
  description,
  submitLabel,
  successMessage,
  danger,
  canSubmit = true,
  onOpen,
  onSubmit,
  children,
}: {
  trigger: ReactNode;
  triggerClass: string;
  title: string;
  description?: string;
  submitLabel: string;
  successMessage: string;
  danger?: boolean;
  canSubmit?: boolean;
  onOpen?: () => void;
  onSubmit: () => Promise<Result>;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  // A dialog cannot be closed while it is saving
  function change(next: boolean) {
    if (pending) return;
    if (next) onOpen?.();
    setOpen(next);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = await onSubmit();
      if (!result.success) return void toast.error(result.error ?? "Something went wrong.");
      toast.success(result.message ?? successMessage);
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
      <button type="button" onClick={() => change(true)} className={triggerClass}>{trigger}</button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <form onSubmit={submit}>
            <fieldset disabled={pending} className="min-w-0 space-y-4">
              {children}
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => change(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                    danger ? "bg-red-600 hover:bg-red-700" : "bg-[var(--brand,#4338ca)] hover:bg-[var(--brand-dark,#3730a3)]"
                  }`}
                >
                  {pending ? "Saving..." : submitLabel}
                </button>
              </div>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

const NONE = "__none__";

// A dropdown over id/label pairs, with an optional "none" choice
export function OptionSelect({
  value,
  onChange,
  options,
  placeholder,
  noneLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  noneLabel?: string;
}) {
  return (
    <Select value={value || (noneLabel ? NONE : "")} onValueChange={(next) => onChange(next === NONE ? "" : next)}>
      <SelectTrigger className="w-full border-slate-300 bg-white">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export const dialogInput =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand,#4338ca)] focus:ring-2 focus:ring-[var(--brand-soft,#c7d2fe)]";

export const primaryButton =
  "flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[var(--brand,#4338ca)] px-5 py-3 font-medium text-white shadow-[0_8px_20px_var(--brand-shadow,rgba(67,56,202,0.28))] transition hover:bg-[var(--brand-dark,#3730a3)]";

export const smallButton =
  "cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:text-sm";

export const smallDanger =
  "cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 sm:text-sm";
