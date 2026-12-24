"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DOBPicker } from "../dob";
import { GenderSelect } from "../gender";
import { ClassPicker, EMPTY_PLACEMENT, type Placement } from "./class-picker";
import { Field, FormSection, SubmitBar, inputClass } from "../field";
import { createStudent } from "@/app/actions/students/create-students";

const EMPTY = { fullName: "", email: "", password: "", address: "", parent_name: "", parent_number: "" };

export default function AddStudents({
  schoolId,
  onPendingChange,
}: {
  schoolId: string;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [values, setValues] = useState(EMPTY);
  const [placement, setPlacement] = useState<Placement>(EMPTY_PLACEMENT);
  const [dob, setDob] = useState<Date | undefined>();
  const [gender, setGender] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const update = (key: keyof typeof EMPTY, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!placement.complete) {
      toast.error("Please choose the class, and the arm if the class has arms.");
      return;
    }
    setLoading(true);
    onPendingChange?.(true);

    try {
      const result = await createStudent({
        schoolId,
        ...values,
        classId: placement.classId,
        armId: placement.armId,
        departmentId: placement.departmentId,
        gender,
        dob: dob?.toISOString().split("T")[0],
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(`Student created successfully (${result.studentCode})`);
      setValues(EMPTY);
      setPlacement(EMPTY_PLACEMENT);
      setGender("");
      setDob(undefined);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
      onPendingChange?.(false);
    }
  }

  const plain = inputClass.replace("mt-1.5 ", "");

  return (
    <form onSubmit={handleSubmit} aria-busy={loading} className="max-h-[70vh] overflow-y-auto p-1">
      <fieldset disabled={loading} className="min-w-0 space-y-6">
        <FormSection title="Student details">
          <Field label="Full name" required>
            <input required value={values.fullName} onChange={(e) => update("fullName", e.target.value)} className={plain} />
          </Field>
          <Field label="Email" required>
            <input type="email" required value={values.email} onChange={(e) => update("email", e.target.value)} className={plain} />
          </Field>
          <Field label="Password (8+ characters)" required>
            <input type="password" required minLength={8} value={values.password} onChange={(e) => update("password", e.target.value)} className={plain} />
          </Field>

          <div className="text-sm font-medium text-slate-700">
            Class<span className="text-red-500"> *</span>
            <div className="mt-1.5">
              <ClassPicker value={placement} onChange={setPlacement} />
            </div>
          </div>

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
              <input value={values.parent_name} onChange={(e) => update("parent_name", e.target.value)} className={plain} />
            </Field>
            <Field label="Parent number">
              <input type="tel" value={values.parent_number} onChange={(e) => update("parent_number", e.target.value)} className={plain} />
            </Field>
          </div>
          <Field label="Home address">
            <input value={values.address} onChange={(e) => update("address", e.target.value)} className={plain} />
          </Field>
        </FormSection>

        <SubmitBar>
          <button
            type="submit"
            disabled={!placement.complete}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 py-3 font-medium text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
            {loading ? "Adding Student..." : "Add Student"}
          </button>
        </SubmitBar>
      </fieldset>
    </form>
  );
}
