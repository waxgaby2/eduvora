"use client";

import { useState } from "react";
import { assignClassTeacher, placeStudents, setSubjectDepartments } from "@/app/actions/classes/manage-classes";
import { ClassPicker, EMPTY_PLACEMENT, type Placement } from "../student/class-picker";
import { ActionDialog, OptionSelect, smallButton } from "../action-dialog";

type Props = {
  cls: { id: string; name: string; active: boolean };
  arms: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
  // current class teacher id per arm id ("" is the whole class when it has no arms)
  classTeachers: Record<string, string>;
  students: { id: string; name: string }[];
  subjects: { id: string; label: string; departmentIds: string[] }[];
};

const outline = "cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";

export function ClassActions({ cls, arms, departments, teachers, classTeachers, students, subjects }: Props) {
  const keys = arms.length > 0 ? arms.map((a) => ({ key: a.id, label: a.name })) : [{ key: "", label: cls.name }];
  const [picks, setPicks] = useState<Record<string, string>>(classTeachers);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [placement, setPlacement] = useState<Placement>(EMPTY_PLACEMENT);
  const [deptPicks, setDeptPicks] = useState<Record<string, Set<string>>>({});

  if (!cls.active) return null;

  const toggleStudent = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger="Class teacher"
        triggerClass={outline}
        title="Class teacher"
        description={arms.length > 0 ? "Each arm has its own class teacher. The same teacher can look after several arms." : "One class teacher per class."}
        submitLabel="Save"
        successMessage="Class teacher updated"
        onOpen={() => setPicks(classTeachers)}
        onSubmit={async () => {
          for (const { key } of keys) {
            if ((picks[key] ?? "") === (classTeachers[key] ?? "")) continue;
            const result = await assignClassTeacher({ classId: cls.id, armId: key || null, teacherId: picks[key] || null });
            if (!result.success) return result;
          }
          return { success: true };
        }}
      >
        {keys.map(({ key, label }) => (
          <div key={key || "class"} className="text-sm font-medium text-slate-700">
            {arms.length > 0 ? `Arm ${label}` : label}
            <div className="mt-1.5">
              <OptionSelect
                value={picks[key] ?? ""}
                onChange={(teacherId) => setPicks((prev) => ({ ...prev, [key]: teacherId }))}
                options={teachers.map((t) => ({ value: t.id, label: t.name }))}
                placeholder="Choose a teacher"
                noneLabel="No class teacher"
              />
            </div>
          </div>
        ))}
      </ActionDialog>

      <ActionDialog
        trigger="Move or promote students"
        triggerClass={outline}
        title="Move or promote students"
        description="Choose students and update their current class, arm or department placement. Their earlier classes stay in their history."
        submitLabel={`Move ${picked.size || ""} student${picked.size === 1 ? "" : "s"}`.replace("  ", " ")}
        successMessage="Students moved"
        canSubmit={picked.size > 0 && placement.complete}
        onOpen={() => { setPicked(new Set()); setPlacement(EMPTY_PLACEMENT); }}
        onSubmit={async () => {
          const result = await placeStudents({
            studentIds: [...picked],
            classId: placement.classId,
            armId: placement.armId,
            departmentId: placement.departmentId,
          });
          if (!result.success) return result;
          const skipped = result.skipped ?? 0;
          return {
            success: true,
            message: skipped > 0 ? `${skipped} inactive student${skipped === 1 ? " was" : "s were"} not moved.` : undefined,
          };
        }}
      >
        {students.length === 0 ? (
          <p className="text-sm text-slate-500">There are no students here to move.</p>
        ) : (
          <>
            <div>
              <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700">
                Students
                <button type="button" className="cursor-pointer text-xs text-[var(--brand,#4338ca)] hover:underline" onClick={() => setPicked(picked.size === students.length ? new Set() : new Set(students.map((s) => s.id)))}>
                  {picked.size === students.length ? "Clear all" : "Select all"}
                </button>
              </div>
              <ul className="max-h-[30vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {students.map((s) => (
                  <li key={s.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm text-slate-800 hover:bg-slate-50">
                      <input type="checkbox" checked={picked.has(s.id)} onChange={(e) => toggleStudent(s.id, e.target.checked)} className="h-4 w-4 accent-[var(--brand,#4338ca)]" />
                      {s.name}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <div className="text-sm font-medium text-slate-700">
              Move to
              <div className="mt-1.5">
                <ClassPicker value={placement} onChange={setPlacement} />
              </div>
            </div>
          </>
        )}
      </ActionDialog>

      {departments.length > 0 && subjects.length > 0 && (
        <ActionDialog
          trigger="Department subjects"
          triggerClass={outline}
          title="Subjects by department"
          description="Leave every box empty for a subject taken by all departments. Tick departments to limit it to them."
          submitLabel="Save"
          successMessage="Department subjects saved"
          onOpen={() => setDeptPicks(Object.fromEntries(subjects.map((s) => [s.id, new Set(s.departmentIds)])))}
          onSubmit={async () => {
            for (const subject of subjects) {
              const now = deptPicks[subject.id] ?? new Set<string>();
              const before = new Set(subject.departmentIds);
              if (now.size === before.size && [...now].every((id) => before.has(id))) continue;
              const result = await setSubjectDepartments({ classId: cls.id, subjectId: subject.id, departmentIds: [...now] });
              if (!result.success) return result;
            }
            return { success: true };
          }}
        >
          <ul className="max-h-[45vh] space-y-3 overflow-y-auto">
            {subjects.map((subject) => (
              <li key={subject.id} className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-sm font-semibold text-slate-900">{subject.label}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {departments.map((d) => (
                    <label key={d.id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={deptPicks[subject.id]?.has(d.id) ?? false}
                        onChange={(e) =>
                          setDeptPicks((prev) => {
                            const next = new Set(prev[subject.id] ?? []);
                            if (e.target.checked) next.add(d.id);
                            else next.delete(d.id);
                            return { ...prev, [subject.id]: next };
                          })
                        }
                        className="h-4 w-4 accent-[var(--brand,#4338ca)]"
                      />
                      {d.name}
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </ActionDialog>
      )}
    </div>
  );
}
