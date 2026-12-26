"use client";

import { useState } from "react";
import {
  createArm,
  createClass,
  createDepartment,
  setArmActive,
  setClassActive,
  setDepartmentActive,
  updateArm,
  updateClass,
  updateDepartment,
} from "@/app/actions/classes/manage-classes";
import { SECTIONS, isSenior } from "@/app/lib/class-structure";
import { ActionDialog, OptionSelect, dialogInput, primaryButton, smallButton, smallDanger } from "../action-dialog";

const sectionOptions = SECTIONS.map((s) => ({ value: s.value, label: s.label }));

export function AddClassButton() {
  const [name, setName] = useState("");
  const [section, setSection] = useState("");

  return (
    <ActionDialog
      trigger="+ Add class"
      triggerClass={primaryButton}
      title="Add a class"
      description="A class is a year group such as Primary 3, JSS 1 or SS 1. Arms and departments are added afterwards, only if you need them."
      submitLabel="Add class"
      successMessage="Class added"
      canSubmit={!!name.trim() && !!section}
      onOpen={() => { setName(""); setSection(""); }}
      onSubmit={() => createClass({ name, section })}
    >
      <label className="block text-sm font-medium text-slate-700">
        Class name
        <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. JSS 1" className={dialogInput} />
      </label>
      <div className="text-sm font-medium text-slate-700">
        School section
        <div className="mt-1.5">
          <OptionSelect value={section} onChange={setSection} options={sectionOptions} placeholder="Choose a section" />
        </div>
      </div>
    </ActionDialog>
  );
}

type Cls = { id: string; name: string; section: string; active: boolean };

// Add arm, add department (senior secondary only), edit and deactivate for one class
export function ClassMenu({ cls }: { cls: Cls }) {
  const [arm, setArm] = useState("");
  const [department, setDepartment] = useState("");
  const [name, setName] = useState(cls.name);
  const [section, setSection] = useState(cls.section);

  if (!cls.active) {
    return (
      <ActionDialog trigger="Reactivate class" triggerClass={smallButton} title={`Reactivate ${cls.name}?`} submitLabel="Reactivate" successMessage="Class reactivated" onSubmit={() => setClassActive({ id: cls.id, active: true })} />
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger="+ Add arm"
        triggerClass={smallButton}
        title={`Add an arm to ${cls.name}`}
        description="Arms are separate classrooms, such as A, B or Blue. Leave a class without arms if it has only one classroom."
        submitLabel="Add arm"
        successMessage="Arm added"
        canSubmit={!!arm.trim()}
        onOpen={() => setArm("")}
        onSubmit={() => createArm({ classId: cls.id, name: arm })}
      >
        <label className="block text-sm font-medium text-slate-700">
          Arm name
          <input required maxLength={30} value={arm} onChange={(e) => setArm(e.target.value)} placeholder="A, B, Blue, Gold..." className={dialogInput} />
        </label>
        {isSenior(cls.section) && <p className="text-xs text-slate-500">If you run Science, Arts and Commercial as separate classrooms, you can add them here as arms.</p>}
      </ActionDialog>

      {isSenior(cls.section) && (
        <ActionDialog
          trigger="+ Add department"
          triggerClass={smallButton}
          title={`Add a department to ${cls.name}`}
          description="Departments group students by specialisation without creating new classrooms. They are optional."
          submitLabel="Add department"
          successMessage="Department added"
          canSubmit={!!department.trim()}
          onOpen={() => setDepartment("")}
          onSubmit={() => createDepartment({ classId: cls.id, name: department })}
        >
          <label className="block text-sm font-medium text-slate-700">
            Department name
            <input required maxLength={30} value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Science, Arts, Commercial..." className={dialogInput} />
          </label>
        </ActionDialog>
      )}

      <ActionDialog
        trigger="Edit"
        triggerClass={smallButton}
        title={`Edit ${cls.name}`}
        description="Students, subjects and teachers stay with the class when you rename it."
        submitLabel="Save"
        successMessage="Class saved"
        canSubmit={!!name.trim() && !!section}
        onOpen={() => { setName(cls.name); setSection(cls.section); }}
        onSubmit={() => updateClass({ id: cls.id, name, section })}
      >
        <label className="block text-sm font-medium text-slate-700">
          Class name
          <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={dialogInput} />
        </label>
        <div className="text-sm font-medium text-slate-700">
          School section
          <div className="mt-1.5">
            <OptionSelect value={section} onChange={setSection} options={sectionOptions} placeholder="Choose a section" />
          </div>
        </div>
      </ActionDialog>

      <ActionDialog
        trigger="Deactivate"
        triggerClass={smallDanger}
        title={`Deactivate ${cls.name}?`}
        description="The class is hidden from new assignments. Nothing is deleted, and it only works once every student has been moved or promoted out."
        submitLabel="Deactivate"
        successMessage="Class deactivated"
        danger
        onSubmit={() => setClassActive({ id: cls.id, active: false })}
      />
    </div>
  );
}

// Rename or deactivate one arm or one department
export function ItemMenu({ kind, item }: { kind: "arm" | "department"; item: { id: string; name: string; active: boolean } }) {
  const [name, setName] = useState(item.name);
  const label = kind === "arm" ? "arm" : "department";
  const rename = kind === "arm" ? updateArm : updateDepartment;
  const toggle = kind === "arm" ? setArmActive : setDepartmentActive;

  return (
    <span className="inline-flex gap-1.5">
      <ActionDialog
        trigger="Rename"
        triggerClass="cursor-pointer text-xs font-medium text-[var(--brand,#4338ca)] hover:underline"
        title={`Rename ${item.name}`}
        submitLabel="Save"
        successMessage={`${label[0].toUpperCase()}${label.slice(1)} renamed`}
        canSubmit={!!name.trim()}
        onOpen={() => setName(item.name)}
        onSubmit={() => rename({ id: item.id, name })}
      >
        <label className="block text-sm font-medium text-slate-700">
          Name
          <input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} className={dialogInput} />
        </label>
      </ActionDialog>
      <ActionDialog
        trigger={item.active ? "Deactivate" : "Reactivate"}
        triggerClass={`cursor-pointer text-xs font-medium hover:underline ${item.active ? "text-red-600" : "text-[var(--brand,#4338ca)]"}`}
        title={`${item.active ? "Deactivate" : "Reactivate"} ${item.name}?`}
        description={item.active ? `Nothing is deleted. This only works once no students are in this ${label}.` : `The ${label} can be used again.`}
        submitLabel={item.active ? "Deactivate" : "Reactivate"}
        successMessage={item.active ? `${label[0].toUpperCase()}${label.slice(1)} deactivated` : `${label[0].toUpperCase()}${label.slice(1)} reactivated`}
        danger={item.active}
        onSubmit={() => toggle({ id: item.id, active: !item.active })}
      />
    </span>
  );
}
