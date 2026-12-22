"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/app/lib/client";
import { OptionSelect } from "../action-dialog";

type Room = {
  id: string;
  name: string;
  arm: string | null;
  levelId: string;
  levelName: string;
  levelOrder: number;
  streamId: string | null;
  streamName: string | null;
};

const NONE = "__none__";
const one = (value: any) => (Array.isArray(value) ? value[0] : value);

// The school's active classrooms, with their level and stream (RLS limits this to the school)
export function useClassRooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function load() {
      const { data, error } = await createClient()
        .from("classes")
        .select("id, class_name, arm, level_id, stream_id, class_levels(name, sort_order, is_active), class_streams(name, is_active)")
        .eq("is_active", true);
      if (error) throw error;
      setRooms(
        (data as any[])
          .filter((row) => one(row.class_levels)?.is_active !== false && one(row.class_streams)?.is_active !== false)
          .map((row) => ({
            id: row.id as string,
            name: row.class_name as string,
            arm: (row.arm as string | null) ?? null,
            levelId: row.level_id as string,
            levelName: one(row.class_levels)?.name as string,
            levelOrder: (one(row.class_levels)?.sort_order as number) ?? 0,
            streamId: (row.stream_id as string | null) ?? null,
            streamName: (one(row.class_streams)?.name as string | undefined) ?? null,
          }))
      );
    }
    load().catch(() => setError(true));
  }, []);

  return { rooms, error };
}

// Level, then stream (only when the level has streams), then arm (only when there is a choice)
export function ClassPicker({
  value,
  onChange,
  exclude,
}: {
  value: string;
  onChange: (id: string, name: string) => void;
  exclude?: string;
}) {
  const { rooms, error } = useClassRooms();
  const [levelId, setLevelId] = useState("");
  const [streamKey, setStreamKey] = useState("");

  if (error) return <p role="alert" className="text-sm text-red-500">Could not load classes. Close this window and open it again to retry.</p>;
  if (rooms === null) return <p className="text-sm text-slate-500">Loading classes...</p>;

  const list = rooms.filter((room) => room.id !== exclude);
  if (list.length === 0) return <p className="text-sm text-slate-500">No classes available yet. Add one under Classes first.</p>;

  const levels = [...new Map(list.map((r) => [r.levelId, r])).values()].sort((a, b) => a.levelOrder - b.levelOrder || a.levelName.localeCompare(b.levelName, undefined, { numeric: true }));
  const inLevel = list.filter((room) => room.levelId === levelId);
  const streams = [...new Map(inLevel.filter((r) => r.streamId).map((r) => [r.streamId as string, r.streamName as string])).entries()];
  const hasStreams = streams.length > 0;
  const inStream = hasStreams ? inLevel.filter((r) => (streamKey === NONE ? !r.streamId : r.streamId === streamKey)) : inLevel;
  const needsStream = hasStreams && !streamKey;
  const needsArm = !needsStream && inStream.length > 1;

  function settle(nextLevel: string, nextStream: string) {
    const here = list.filter((room) => room.levelId === nextLevel);
    const streamed = here.some((r) => r.streamId);
    if (streamed && !nextStream) return onChange("", "");
    const matching = streamed ? here.filter((r) => (nextStream === NONE ? !r.streamId : r.streamId === nextStream)) : here;
    if (matching.length === 1) onChange(matching[0].id, matching[0].name);
    else onChange("", "");
  }

  return (
    <div className="space-y-2">
      <OptionSelect
        value={levelId}
        onChange={(next) => { setLevelId(next); setStreamKey(""); settle(next, ""); }}
        options={levels.map((r) => ({ value: r.levelId, label: r.levelName }))}
        placeholder="Select class level"
      />
      {levelId && hasStreams && (
        <OptionSelect
          value={streamKey}
          onChange={(next) => { setStreamKey(next); settle(levelId, next); }}
          options={[
            ...streams.map(([id, name]) => ({ value: id, label: name })),
            ...(inLevel.some((r) => !r.streamId) ? [{ value: NONE, label: "No stream" }] : []),
          ]}
          placeholder="Select stream"
        />
      )}
      {levelId && needsArm && (
        <OptionSelect
          value={inStream.some((r) => r.id === value) ? value : ""}
          onChange={(id) => { const room = inStream.find((r) => r.id === id); if (room) onChange(room.id, room.name); }}
          options={inStream.map((r) => ({ value: r.id, label: r.arm ?? "Whole class" }))}
          placeholder="Select arm"
        />
      )}
      {value && <p className="text-xs text-slate-500">{`Selected: ${list.find((r) => r.id === value)?.name ?? ""}`}</p>}
    </div>
  );
}
