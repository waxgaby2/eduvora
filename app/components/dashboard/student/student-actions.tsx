"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DOBPicker } from "../dob";
import { GenderSelect } from "../gender";
import { ClassPicker, EMPTY_PLACEMENT, type Placement } from "./class-picker";
import { Field, FormSection, SubmitBar, inputClass } from "../field";
import { placeStudents } from "@/app/actions/classes/manage-classes";
import { setStudentStatus, updateStudent } from "@/app/actions/students/manage-students";

type Student = {
  id: string;
  fullName: string;
  dob: string;
  gender: string;
  address: string;
  parentName: string;
  parentNumber: string;
  className: string;
  status: string;
};

type Open = "edit" | "class" | "status" | null;

const plainInput = inputClass.replace("mt-1.5 ", "");
const outlineButton =
  "cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export function StudentActions({ student, currentPlacement }: { student: Student; currentPlacement: Placement }) {
  const [open, setOpen] = useState<Open>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const [values, setValues] = useState({
    fullName: student.fullName,
    address: student.address,
    parentName: student.parentName,
    parentNumber: student.parentNumber,
  });
  const [gender, setGender] = useState(student.gender);
  const [dob, setDob] = useState<Date | undefined>(student.dob ? new Date(`${student.dob}T12:00:00`) : undefined);
  const [placement, setPlacement] = useState<Placement>(currentPlacement);

  const active = student.status === "active";
  // A dialog cannot be closed while it is saving
  const toggle = (name: Exclude<Open, null>) => (next: boolean) => {
    if (!pending) setOpen(next ? name : null);
  };

  async function run(action: () => Promise<{ success: boolean; error?: string }>, done: string) {
    if (pending) return;
    setPending(true);
    try {
      const result = await action();
      if (!result.success) {
        toast.error(result.error ?? "Something went wrong.");
        return;
      }
      toast.success(done);
      setOpen(null);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function handleEdit(e: FormEvent) {
    e.preventDefault();
    run(
      () =>
        updateStudent({
          id: student.id,
          ...values,
          gender,
          dob: dob ? format(dob, "yyyy-MM-dd") : "",
        }),
      "Student updated"
    );
  }

  const update = (key: keyof typeof values, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen("edit")} className="cursor-pointer rounded-xl bg-[var(--brand,#4338ca)] px-4 py-2.5 text-sm font-medium text-white shadow-[0_8px_20px_var(--brand-shadow,rgba(67,56,202,0.28))] hover:bg-[var(--brand-dark,#3730a3)]">
          Edit details
        </button>
        <button type="button" onClick={() => setOpen("class")} className={outlineButton}>
          Change class
        </button>
        <button
          type="button"
          onClick={() => setOpen("status")}
          className={`cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-medium ${
            active ? "border-red-200 text-red-600 hover:bg-red-50" : "border-slate-300 text-slate-700 hover:bg-slate-50"
          }`}
        >
          {active ? "Deactivate" : "Reactivate"}
        </button>
      </div>

      <Dialog open={open === "edit"} onOpenChange={toggle("edit")}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit student details</DialogTitle>
            <DialogDescription>The admission number and login email cannot be changed here.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEdit} aria-busy={pending} className="max-h-[70vh] overflow-y-auto p-1">
            <fieldset disabled={pending} className="min-w-0 space-y-6">
              <FormSection title="Student details">
                <Field label="Full name" required>
                  <input required value={values.fullName} onChange={(e) => update("fullName", e.target.value)} className={plainInput} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Gender">
                    <GenderSelect value={gender} onChange={setGender} />
                  </Field>
                  <Field label="Date of birth">
                    <DOBPicker value={dob} onChange={setDob} />
                  </Field>
                </div>
              </FormSection>
              <FormSection title="Parent or guardian">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Parent name">
                    <input value={values.parentName} onChange={(e) => update("parentName", e.target.value)} className={plainInput} />
                  </Field>
                  <Field label="Parent number">
                    <input type="tel" value={values.parentNumber} onChange={(e) => update("parentNumber", e.target.value)} className={plainInput} />
                  </Field>
                </div>
                <Field label="Home address">
                  <input value={values.address} onChange={(e) => update("address", e.target.value)} className={plainInput} />
                </Field>
              </FormSection>
              <SubmitBar>
                <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl py-3 font-medium text-white disabled:opacity-50">
                  {pending && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
                  {pending ? "Saving..." : "Save changes"}
                </button>
              </SubmitBar>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={open === "class"}
        onOpenChange={(next) => {
          if (next) setPlacement(currentPlacement);
          toggle("class")(next);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Change class</DialogTitle>
            <DialogDescription>
              Current class: {student.className || "none"}. Choose a class and, where applicable, an arm or department.
            </DialogDescription>
          </DialogHeader>
          <fieldset disabled={pending} className="space-y-5">
            <Field label="New placement" required>
              <ClassPicker value={placement} onChange={setPlacement} />
            </Field>
            <button
              type="button"
              disabled={
                pending ||
                !placement.complete ||
                (placement.classId === currentPlacement.classId &&
                  placement.armId === currentPlacement.armId &&
                  placement.departmentId === currentPlacement.departmentId)
              }
              onClick={() =>
                run(
                  () =>
                    placeStudents({
                      studentIds: [student.id],
                      classId: placement.classId,
                      armId: placement.armId,
                      departmentId: placement.departmentId,
                    }),
                  "Student placement updated"
                )
              }
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--brand,#4338ca)] py-3 font-medium text-white hover:bg-[var(--brand-dark,#3730a3)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Saving..." : "Save placement"}
            </button>
          </fieldset>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "status"} onOpenChange={toggle("status")}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>{active ? "Deactivate this student?" : "Reactivate this student?"}</DialogTitle>
            <DialogDescription>
              {active
                ? "They will no longer be able to log in. Their records are kept, and you can reactivate them at any time."
                : "They will be able to log in again."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={pending} onClick={() => setOpen(null)} className={outlineButton}>
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(
                  () => setStudentStatus({ id: student.id, status: active ? "inactive" : "active" }),
                  active ? "Student deactivated" : "Student reactivated"
                )
              }
              className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50 ${
                active ? "bg-red-600 hover:bg-red-700" : "bg-[var(--brand,#4338ca)] hover:bg-[var(--brand-dark,#3730a3)]"
              }`}
            >
              {pending ? "Saving..." : active ? "Deactivate" : "Reactivate"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
