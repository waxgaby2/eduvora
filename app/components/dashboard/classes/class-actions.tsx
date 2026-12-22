"use client";

import { useState } from "react";
import { assignClassTeacher, moveStudents, setRoomActive, updateRoom } from "@/app/actions/classes/manage-classes";
import { ClassPicker } from "../student/class-picker";
import { ActionDialog, OptionSelect, dialogInput, smallButton, smallDanger } from "../action-dialog";

type Props = {
  room: { id: string; name: string; arm: string; streamId: string; active: boolean };
  streams: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
  currentTeacherId: string;
  students: { id: string; name: string }[];
};

const solid =
  "cursor-pointer rounded-xl bg-[var(--brand,#4338ca)] px-4 py-2.5 text-sm font-medium text-white shadow-[0_8px_20px_var(--brand-shadow,rgba(67,56,202,0.28))] hover:bg-[var(--brand-dark,#3730a3)]";
const outline = "cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";

export function ClassActions({ room, streams, teachers, currentTeacherId, students }: Props) {
  const [name, setName] = useState(room.name);
  const [arm, setArm] = useState(room.arm);
  const [streamId, setStreamId] = useState(room.streamId);
  const [teacherId, setTeacherId] = useState(currentTeacherId);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState({ id: "", name: "" });

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="flex flex-wrap gap-2">
      {room.active && (
        <>
          <ActionDialog
            trigger="Edit details"
            triggerClass={solid}
            title="Edit class details"
            description="Students, subjects and teachers stay with the class when you rename it."
            submitLabel="Save"
            successMessage="Class saved"
            canSubmit={!!name.trim()}
            onOpen={() => { setName(room.name); setArm(room.arm); setStreamId(room.streamId); }}
            onSubmit={() => updateRoom({ id: room.id, displayName: name, arm, streamId })}
          >
            <label className="block text-sm font-medium text-slate-700">
              Class name
              <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={dialogInput} />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Arm (optional)
              <input maxLength={30} value={arm} onChange={(e) => setArm(e.target.value)} className={dialogInput} />
            </label>
            {streams.length > 0 && (
              <div className="text-sm font-medium text-slate-700">
                Stream (optional)
                <div className="mt-1.5">
                  <OptionSelect value={streamId} onChange={setStreamId} options={streams.map((s) => ({ value: s.id, label: s.name }))} placeholder="No stream" noneLabel="No stream" />
                </div>
              </div>
            )}
          </ActionDialog>

          <ActionDialog
            trigger="Class teacher"
            triggerClass={outline}
            title="Class teacher"
            description="One class teacher per class. The same teacher can look after several classes."
            submitLabel="Save"
            successMessage="Class teacher updated"
            onOpen={() => setTeacherId(currentTeacherId)}
            onSubmit={() => assignClassTeacher({ classId: room.id, teacherId: teacherId || null })}
          >
            <OptionSelect value={teacherId} onChange={setTeacherId} options={teachers.map((t) => ({ value: t.id, label: t.name }))} placeholder="Choose a teacher" noneLabel="No class teacher" />
          </ActionDialog>

          <ActionDialog
            trigger="Move students"
            triggerClass={outline}
            title={`Move students out of ${room.name}`}
            description="Their earlier class stays in their history."
            submitLabel={`Move ${picked.size || ""} student${picked.size === 1 ? "" : "s"}`.replace("  ", " ")}
            successMessage="Students moved"
            canSubmit={picked.size > 0 && !!target.id}
            onOpen={() => { setPicked(new Set()); setTarget({ id: "", name: "" }); }}
            onSubmit={() => moveStudents({ studentIds: [...picked], toClassId: target.id })}
          >
            {students.length === 0 ? (
              <p className="text-sm text-slate-500">There are no students in this class to move.</p>
            ) : (
              <>
                <div>
                  <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700">
                    Students
                    <button type="button" className="cursor-pointer text-xs text-[var(--brand,#4338ca)] hover:underline" onClick={() => setPicked(picked.size === students.length ? new Set() : new Set(students.map((s) => s.id)))}>
                      {picked.size === students.length ? "Clear all" : "Select all"}
                    </button>
                  </div>
                  <ul className="max-h-[32vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                    {students.map((s) => (
                      <li key={s.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm text-slate-800 hover:bg-slate-50">
                          <input type="checkbox" checked={picked.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} className="h-4 w-4 accent-[var(--brand,#4338ca)]" />
                          {s.name}
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="text-sm font-medium text-slate-700">
                  Move to
                  <div className="mt-1.5">
                    <ClassPicker value={target.id} exclude={room.id} onChange={(id, label) => setTarget({ id, name: label })} />
                  </div>
                </div>
              </>
            )}
          </ActionDialog>
        </>
      )}

      <ActionDialog
        trigger={room.active ? "Deactivate" : "Reactivate"}
        triggerClass={room.active ? smallDanger.replace("px-3 py-1.5 text-xs sm:text-sm", "px-4 py-2.5 text-sm") : smallButton.replace("px-3 py-1.5 text-xs sm:text-sm", "px-4 py-2.5 text-sm")}
        title={`${room.active ? "Deactivate" : "Reactivate"} ${room.name}?`}
        description={room.active ? "The class is hidden from new assignments. Nothing is deleted. It only works once every student has been moved out." : "The class can be used again."}
        submitLabel={room.active ? "Deactivate" : "Reactivate"}
        successMessage={room.active ? "Class deactivated" : "Class reactivated"}
        danger={room.active}
        onSubmit={() => setRoomActive({ id: room.id, active: !room.active })}
      />
    </div>
  );
}
