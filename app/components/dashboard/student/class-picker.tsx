"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/app/lib/client";
import { isSenior } from "@/app/lib/class-structure";
import { OptionSelect } from "../action-dialog";

type Cls = { id: string; name: string; section: string; order: number };
type Item = { id: string; classId: string; name: string };

export type Placement = {
  classId: string;
  armId: string;
  departmentId: string;
  // true once every choice this class requires has been made
  complete: boolean;
};

export const EMPTY_PLACEMENT: Placement = { classId: "", armId: "", departmentId: "", complete: false };

// The school's active classes with their active arms and departments (RLS limits this to the school)
export function useClassStructure() {
  const [data, setData] = useState<{ classes: Cls[]; arms: Item[]; departments: Item[] } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [classes, arms, departments] = await Promise.all([
        supabase.from("classes").select("id, class_name, section, sort_order").eq("is_active", true),
        supabase.from("class_arms").select("id, class_id, name").eq("is_active", true),
        supabase.from("class_departments").select("id, class_id, name").eq("is_active", true),
      ]);
      if (classes.error || arms.error || departments.error) throw new Error("load");
      const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });
      setData({
        classes: (classes.data ?? [])
          .map((c) => ({ id: c.id as string, name: c.class_name as string, section: c.section as string, order: c.sort_order as number }))
          .sort((a, b) => a.order - b.order || byName(a, b)),
        arms: (arms.data ?? []).map((a) => ({ id: a.id as string, classId: a.class_id as string, name: a.name as string })).sort(byName),
        departments: (departments.data ?? []).map((d) => ({ id: d.id as string, classId: d.class_id as string, name: d.name as string })).sort(byName),
      });
    }
    load().catch(() => setError(true));
  }, []);

  return { data, error };
}

// Class first. Then an arm, only if that class has arms. Then a department, only for senior
// classes that have departments (and always optional).
export function ClassPicker({
  value,
  onChange,
  exclude,
}: {
  value: Placement;
  onChange: (placement: Placement) => void;
  exclude?: string;
}) {
  const { data, error } = useClassStructure();

  if (error) return <p role="alert" className="text-sm text-red-500">Could not load classes. Close this window and open it again to retry.</p>;
  if (!data) return <p className="text-sm text-slate-500">Loading classes...</p>;

  const classes = data.classes.filter((c) => c.id !== exclude);
  if (classes.length === 0) return <p className="text-sm text-slate-500">No classes available yet. Add one under Classes first.</p>;

  const chosen = classes.find((c) => c.id === value.classId);
  const arms = data.arms.filter((a) => a.classId === value.classId);
  const departments = chosen && isSenior(chosen.section) ? data.departments.filter((d) => d.classId === value.classId) : [];
  const settle = (next: Pick<Placement, "classId" | "armId" | "departmentId">) => {
    const hasArms = data.arms.some((a) => a.classId === next.classId);
    onChange({ ...next, complete: !!next.classId && (!hasArms || !!next.armId) });
  };

  return (
    <div className="space-y-2">
      <OptionSelect
        value={value.classId}
        onChange={(classId) => settle({ classId, armId: "", departmentId: "" })}
        options={classes.map((c) => ({ value: c.id, label: c.name }))}
        placeholder="Select class"
      />
      {arms.length > 0 && (
        <OptionSelect
          value={value.armId}
          onChange={(armId) => settle({ classId: value.classId, armId, departmentId: value.departmentId })}
          options={arms.map((a) => ({ value: a.id, label: a.name }))}
          placeholder="Select arm"
        />
      )}
      {departments.length > 0 && (
        <OptionSelect
          value={value.departmentId}
          onChange={(departmentId) => settle({ classId: value.classId, armId: value.armId, departmentId })}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
          placeholder="Department (optional)"
          noneLabel="No department yet"
        />
      )}
    </div>
  );
}
