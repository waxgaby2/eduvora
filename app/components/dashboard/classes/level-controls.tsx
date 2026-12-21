"use client";

import { useState } from "react";
import {
  addSubjectsToLevel,
  createLevel,
  createRoom,
  createStream,
  setLevelActive,
  setStreamActive,
  updateLevel,
  updateStream,
} from "@/app/actions/classes/manage-classes";
import { SECTIONS, roomName } from "@/app/lib/class-structure";
import { ActionDialog, OptionSelect, dialogInput, primaryButton, smallButton, smallDanger } from "../action-dialog";

export function AddLevelButton() {
  const [name, setName] = useState("");
  const [section, setSection] = useState("");
  const [withRoom, setWithRoom] = useState(true);

  return (
    <ActionDialog
      trigger="+ Add level"
      triggerClass={primaryButton}
      title="Add a class level"
      description="A level is a year group such as JSS 1 or Primary 3. Arms and streams come after."
      submitLabel="Add level"
      successMessage="Level added"
      canSubmit={!!name.trim() && !!section}
      onOpen={() => { setName(""); setSection(""); setWithRoom(true); }}
      onSubmit={() => createLevel({ name, section, createRoom: withRoom })}
    >
      <label className="block text-sm font-medium text-slate-700">
        Level name
        <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. JSS 1" className={dialogInput} />
      </label>
      <div className="text-sm font-medium text-slate-700">
        School section
        <div className="mt-1.5">
          <OptionSelect value={section} onChange={setSection} options={SECTIONS.map((s) => ({ value: s.value, label: s.label }))} placeholder="Choose a section" />
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
        <input type="checkbox" checked={withRoom} onChange={(e) => setWithRoom(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand,#4338ca)]" />
        <span>Create a single class for this level now. Untick it if you will add arms or streams instead.</span>
      </label>
    </ActionDialog>
  );
}

type Level = { id: string; name: string; section: string; active: boolean };
type Stream = { id: string; name: string };

// Arms, streams, renaming and bulk subjects for one level
export function LevelMenu({
  level,
  streams,
  subjects,
  hasRooms,
}: {
  level: Level;
  streams: Stream[];
  subjects: { id: string; label: string }[];
  hasRooms: boolean;
}) {
  const [arm, setArm] = useState("");
  const [streamId, setStreamId] = useState("");
  const [display, setDisplay] = useState("");
  const [edited, setEdited] = useState(false);
  const [streamName, setStreamName] = useState("");
  const [editName, setEditName] = useState(level.name);
  const [editSection, setEditSection] = useState(level.section);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const stream = streams.find((s) => s.id === streamId);
  const suggested = roomName(level.name, stream?.name, arm.trim() || null);

  if (!level.active) {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionDialog trigger="Reactivate level" triggerClass={smallButton} title={`Reactivate ${level.name}?`} description="Its classes stay hidden until you reactivate them one by one." submitLabel="Reactivate" successMessage="Level reactivated" onSubmit={() => setLevelActive({ id: level.id, active: true })} />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger="+ Add arm"
        triggerClass={smallButton}
        title={`Add a class to ${level.name}`}
        description="Leave the arm empty if this level only has one classroom."
        submitLabel="Add class"
        successMessage="Class added"
        onOpen={() => { setArm(""); setStreamId(""); setDisplay(""); setEdited(false); }}
        onSubmit={() => createRoom({ levelId: level.id, streamId, arm, displayName: edited ? display : suggested })}
      >
        {streams.length > 0 && (
          <div className="text-sm font-medium text-slate-700">
            Stream (optional)
            <div className="mt-1.5">
              <OptionSelect value={streamId} onChange={setStreamId} options={streams.map((s) => ({ value: s.id, label: s.name }))} placeholder="No stream" noneLabel="No stream" />
            </div>
          </div>
        )}
        <label className="block text-sm font-medium text-slate-700">
          Arm (optional)
          <input maxLength={30} value={arm} onChange={(e) => setArm(e.target.value)} placeholder="A, B, Blue, Gold..." className={dialogInput} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Class name
          <input required maxLength={60} value={edited ? display : suggested} onChange={(e) => { setDisplay(e.target.value); setEdited(true); }} className={dialogInput} />
        </label>
      </ActionDialog>

      <ActionDialog
        trigger="+ Add stream"
        triggerClass={smallButton}
        title={`Add a stream to ${level.name}`}
        description="Streams are optional, for example Science, Arts or Commercial."
        submitLabel="Add stream"
        successMessage="Stream added"
        canSubmit={!!streamName.trim()}
        onOpen={() => setStreamName("")}
        onSubmit={() => createStream({ levelId: level.id, name: streamName })}
      >
        <label className="block text-sm font-medium text-slate-700">
          Stream name
          <input required maxLength={30} value={streamName} onChange={(e) => setStreamName(e.target.value)} placeholder="e.g. Science" className={dialogInput} />
        </label>
      </ActionDialog>

      {hasRooms && subjects.length > 0 && (
        <ActionDialog
          trigger="Subjects for all arms"
          triggerClass={smallButton}
          title={`Add subjects to every ${level.name} class`}
          description="Ticked subjects are added to all active arms of this level. Nothing is removed."
          submitLabel="Add subjects"
          successMessage="Subjects added"
          canSubmit={picked.size > 0}
          onOpen={() => setPicked(new Set())}
          onSubmit={() => addSubjectsToLevel({ levelId: level.id, subjectIds: [...picked] })}
        >
          <ul className="max-h-[40vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {subjects.map((subject) => (
              <li key={subject.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm text-slate-800 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={picked.has(subject.id)}
                    onChange={(e) => setPicked((prev) => { const next = new Set(prev); if (e.target.checked) next.add(subject.id); else next.delete(subject.id); return next; })}
                    className="h-4 w-4 accent-[var(--brand,#4338ca)]"
                  />
                  {subject.label}
                </label>
              </li>
            ))}
          </ul>
        </ActionDialog>
      )}

      <ActionDialog
        trigger="Edit"
        triggerClass={smallButton}
        title={`Edit ${level.name}`}
        description="Classes that still use their automatic name are renamed too."
        submitLabel="Save"
        successMessage="Level saved"
        canSubmit={!!editName.trim() && !!editSection}
        onOpen={() => { setEditName(level.name); setEditSection(level.section); }}
        onSubmit={() => updateLevel({ id: level.id, name: editName, section: editSection })}
      >
        <label className="block text-sm font-medium text-slate-700">
          Level name
          <input required maxLength={40} value={editName} onChange={(e) => setEditName(e.target.value)} className={dialogInput} />
        </label>
        <div className="text-sm font-medium text-slate-700">
          School section
          <div className="mt-1.5">
            <OptionSelect value={editSection} onChange={setEditSection} options={SECTIONS.map((s) => ({ value: s.value, label: s.label }))} placeholder="Choose a section" />
          </div>
        </div>
      </ActionDialog>

      <ActionDialog
        trigger="Deactivate"
        triggerClass={smallDanger}
        title={`Deactivate ${level.name}?`}
        description="The level and its classes are hidden. Nothing is deleted, and it only works when no students are enrolled."
        submitLabel="Deactivate"
        successMessage="Level deactivated"
        danger
        onSubmit={() => setLevelActive({ id: level.id, active: false })}
      />
    </div>
  );
}

export function StreamMenu({ stream }: { stream: Stream & { active: boolean } }) {
  const [name, setName] = useState(stream.name);
  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger="Rename"
        triggerClass={smallButton}
        title={`Rename ${stream.name}`}
        submitLabel="Save"
        successMessage="Stream renamed"
        canSubmit={!!name.trim()}
        onOpen={() => setName(stream.name)}
        onSubmit={() => updateStream({ id: stream.id, name })}
      >
        <label className="block text-sm font-medium text-slate-700">
          Stream name
          <input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} className={dialogInput} />
        </label>
      </ActionDialog>
      <ActionDialog
        trigger={stream.active ? "Deactivate" : "Reactivate"}
        triggerClass={stream.active ? smallDanger : smallButton}
        title={`${stream.active ? "Deactivate" : "Reactivate"} ${stream.name}?`}
        description={stream.active ? "Its classes are hidden. It only works when no students are enrolled in them." : "The stream is available again. Its classes stay hidden until reactivated."}
        submitLabel={stream.active ? "Deactivate" : "Reactivate"}
        successMessage={stream.active ? "Stream deactivated" : "Stream reactivated"}
        danger={stream.active}
        onSubmit={() => setStreamActive({ id: stream.id, active: !stream.active })}
      />
    </div>
  );
}
