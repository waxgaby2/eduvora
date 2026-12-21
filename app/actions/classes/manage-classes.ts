"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/app/lib/supabase/server";
import { SECTIONS, roomName } from "@/app/lib/class-structure";

const fail = (error: string) => ({ success: false as const, error });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The school always comes from the verified session, never from the browser.
// RLS and column permissions in the database enforce the same rule again.
async function requireSchool() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: school } = await supabase.from("schools").select("id").eq("id", user.id).maybeSingle();
  return school ? { supabase, schoolId: school.id as string } : null;
}

type Ctx = NonNullable<Awaited<ReturnType<typeof requireSchool>>>;

function refresh() {
  for (const path of ["/dashboard/classes", "/dashboard/students", "/dashboard/subjects", "/dashboard/teachers"]) {
    revalidatePath(path, "layout");
  }
  revalidatePath("/dashboard");
}

const clean = (value: unknown, min: number, max: number) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length >= min && text.length <= max ? text : null;
};

const duplicate = (error: { message?: string }) =>
  error.message?.includes("classes_room_key")
    ? "That arm already exists in this level or stream."
    : "A class with that name already exists.";

function sortFor(section: string, name: string) {
  const rank: Record<string, number> = { nursery: 1, primary: 2, junior_secondary: 3, senior_secondary: 4, other: 5 };
  const digits = name.match(/[0-9]+/)?.[0] ?? "0";
  return (rank[section] ?? 5) * 100 + parseInt(digits.slice(0, 6), 10);
}

async function activeStudentCount(ctx: Ctx, classIds: string[]) {
  if (classIds.length === 0) return 0;
  const { count, error } = await ctx.supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("school_id", ctx.schoolId)
    .eq("status", "active")
    .in("class_id", classIds);
  if (error) throw error;
  return count ?? 0;
}

async function endClassTeachers(ctx: Ctx, classIds: string[]) {
  if (classIds.length === 0) return;
  await ctx.supabase
    .from("class_teachers")
    .update({ ended_at: new Date().toISOString() })
    .in("class_id", classIds)
    .is("ended_at", null);
}

// Classrooms still carrying their automatic name follow a renamed level or stream
async function renameFollowers(
  ctx: Ctx,
  levelId: string,
  before: { level: string; streams: Record<string, string> },
  after: { level: string; streams: Record<string, string> }
) {
  const { data } = await ctx.supabase
    .from("classes")
    .select("id, class_name, arm, stream_id")
    .eq("level_id", levelId)
    .eq("school_id", ctx.schoolId);
  for (const room of data ?? []) {
    const oldName = roomName(before.level, room.stream_id ? before.streams[room.stream_id] : null, room.arm);
    if (room.class_name !== oldName) continue;
    const newName = roomName(after.level, room.stream_id ? after.streams[room.stream_id] : null, room.arm);
    await ctx.supabase.from("classes").update({ class_name: newName }).eq("id", room.id);
  }
}

async function streamNames(ctx: Ctx, levelId: string) {
  const { data } = await ctx.supabase.from("class_streams").select("id, name").eq("level_id", levelId);
  return Object.fromEntries((data ?? []).map((s) => [s.id as string, s.name as string]));
}

export async function createLevel(input: { name: string; section: string; createRoom: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const name = clean(input.name, 2, 40);
    if (!name) return fail("Enter a level name of 2 to 40 characters.");
    if (!SECTIONS.some((s) => s.value === input.section)) return fail("Choose a school section.");

    const { data: level, error } = await ctx.supabase
      .from("class_levels")
      .insert({ school_id: ctx.schoolId, name, section: input.section, sort_order: sortFor(input.section, name) })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return fail("A class level with that name already exists.");
      throw error;
    }

    if (input.createRoom) {
      const { error: roomError } = await ctx.supabase
        .from("classes")
        .insert({ school_id: ctx.schoolId, class_name: name, level_id: level.id });
      if (roomError) {
        await ctx.supabase.from("class_levels").delete().eq("id", level.id);
        return fail(roomError.code === "23505" ? duplicate(roomError) : "Could not add the class. Please try again.");
      }
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createLevel failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

export async function updateLevel(input: { id: string; name: string; section: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Level not found.");
    const name = clean(input.name, 2, 40);
    if (!name) return fail("Enter a level name of 2 to 40 characters.");
    if (!SECTIONS.some((s) => s.value === input.section)) return fail("Choose a school section.");

    const { data: old } = await ctx.supabase.from("class_levels").select("name").eq("id", input.id).eq("school_id", ctx.schoolId).maybeSingle();
    if (!old) return fail("Level not found.");
    const streams = await streamNames(ctx, input.id);

    const { error } = await ctx.supabase
      .from("class_levels")
      .update({ name, section: input.section, sort_order: sortFor(input.section, name) })
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId);
    if (error) {
      if (error.code === "23505") return fail("A class level with that name already exists.");
      throw error;
    }
    if (old.name !== name) await renameFollowers(ctx, input.id, { level: old.name, streams }, { level: name, streams });
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateLevel failed", error);
    return fail("Could not save the level. Please try again.");
  }
}

// Deactivating hides a whole level, but only once nobody is enrolled in it
export async function setLevelActive(input: { id: string; active: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Level not found.");

    const { data: level } = await ctx.supabase.from("class_levels").select("id").eq("id", input.id).eq("school_id", ctx.schoolId).maybeSingle();
    if (!level) return fail("Level not found.");

    if (input.active) {
      const { error } = await ctx.supabase.from("class_levels").update({ is_active: true }).eq("id", input.id);
      if (error) throw error;
    } else {
      const { data: rooms } = await ctx.supabase.from("classes").select("id").eq("level_id", input.id).eq("school_id", ctx.schoolId);
      const ids = (rooms ?? []).map((r) => r.id as string);
      const enrolled = await activeStudentCount(ctx, ids);
      if (enrolled > 0) return fail(`${enrolled} student(s) are still in this level. Move them to another class first.`);
      await endClassTeachers(ctx, ids);
      if (ids.length) await ctx.supabase.from("classes").update({ is_active: false }).in("id", ids);
      await ctx.supabase.from("class_streams").update({ is_active: false }).eq("level_id", input.id);
      const { error } = await ctx.supabase.from("class_levels").update({ is_active: false }).eq("id", input.id);
      if (error) throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setLevelActive failed", error);
    return fail("Could not update the level. Please try again.");
  }
}

export async function createStream(input: { levelId: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.levelId)) return fail("Level not found.");
    const name = clean(input.name, 1, 30);
    if (!name) return fail("Enter a stream name of up to 30 characters.");

    const { data: level } = await ctx.supabase.from("class_levels").select("id").eq("id", input.levelId).eq("school_id", ctx.schoolId).maybeSingle();
    if (!level) return fail("Level not found.");

    const { error } = await ctx.supabase.from("class_streams").insert({ school_id: ctx.schoolId, level_id: input.levelId, name });
    if (error) {
      if (error.code === "23505") return fail("That stream already exists in this level.");
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createStream failed", error);
    return fail("Could not add the stream. Please try again.");
  }
}

export async function updateStream(input: { id: string; name: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Stream not found.");
    const name = clean(input.name, 1, 30);
    if (!name) return fail("Enter a stream name of up to 30 characters.");

    const { data: stream } = await ctx.supabase
      .from("class_streams")
      .select("id, level_id, name, class_levels(name)")
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .maybeSingle();
    if (!stream) return fail("Stream not found.");
    const levelName = ((Array.isArray(stream.class_levels) ? stream.class_levels[0] : stream.class_levels) as { name: string }).name;
    const before = await streamNames(ctx, stream.level_id);

    const { error } = await ctx.supabase.from("class_streams").update({ name }).eq("id", input.id).eq("school_id", ctx.schoolId);
    if (error) {
      if (error.code === "23505") return fail("That stream already exists in this level.");
      throw error;
    }
    await renameFollowers(ctx, stream.level_id, { level: levelName, streams: before }, { level: levelName, streams: { ...before, [input.id]: name } });
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateStream failed", error);
    return fail("Could not save the stream. Please try again.");
  }
}

export async function setStreamActive(input: { id: string; active: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Stream not found.");

    const { data: stream } = await ctx.supabase.from("class_streams").select("id").eq("id", input.id).eq("school_id", ctx.schoolId).maybeSingle();
    if (!stream) return fail("Stream not found.");

    if (!input.active) {
      const { data: rooms } = await ctx.supabase.from("classes").select("id").eq("stream_id", input.id).eq("school_id", ctx.schoolId);
      const ids = (rooms ?? []).map((r) => r.id as string);
      const enrolled = await activeStudentCount(ctx, ids);
      if (enrolled > 0) return fail(`${enrolled} student(s) are still in this stream. Move them to another class first.`);
      await endClassTeachers(ctx, ids);
      if (ids.length) await ctx.supabase.from("classes").update({ is_active: false }).in("id", ids);
    }
    const { error } = await ctx.supabase.from("class_streams").update({ is_active: input.active }).eq("id", input.id);
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setStreamActive failed", error);
    return fail("Could not update the stream. Please try again.");
  }
}

// A classroom: a level, optionally a stream, optionally an arm
export async function createRoom(input: { levelId: string; streamId?: string; arm?: string; displayName?: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.levelId)) return fail("Level not found.");
    const streamId = input.streamId && UUID.test(input.streamId) ? input.streamId : null;
    const arm = clean(input.arm, 1, 30);

    const { data: level } = await ctx.supabase.from("class_levels").select("name, is_active").eq("id", input.levelId).eq("school_id", ctx.schoolId).maybeSingle();
    if (!level) return fail("Level not found.");
    if (!level.is_active) return fail("Reactivate this level before adding classes to it.");
    let streamName: string | null = null;
    if (streamId) {
      const { data: stream } = await ctx.supabase.from("class_streams").select("name").eq("id", streamId).eq("level_id", input.levelId).maybeSingle();
      if (!stream) return fail("That stream does not belong to this level.");
      streamName = stream.name as string;
    }

    const name = clean(input.displayName, 2, 60) ?? roomName(level.name, streamName, arm);
    const { error } = await ctx.supabase
      .from("classes")
      .insert({ school_id: ctx.schoolId, class_name: name, level_id: input.levelId, stream_id: streamId, arm });
    if (error) {
      if (error.code === "23505") return fail(duplicate(error));
      throw error;
    }
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("createRoom failed", error);
    return fail("Could not add the class. Please try again.");
  }
}

export async function updateRoom(input: { id: string; displayName: string; arm?: string; streamId?: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Class not found.");
    const name = clean(input.displayName, 2, 60);
    if (!name) return fail("Enter a class name of 2 to 60 characters.");
    const streamId = input.streamId && UUID.test(input.streamId) ? input.streamId : null;

    // The renamed class keeps its students: they are linked by ID
    const { data, error } = await ctx.supabase
      .from("classes")
      .update({ class_name: name, arm: clean(input.arm, 1, 30), stream_id: streamId })
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .select("id");
    if (error) {
      if (error.code === "23505") return fail(duplicate(error));
      if (error.code === "23503") return fail("That stream does not belong to this level.");
      throw error;
    }
    if (!data?.length) return fail("Class not found.");
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("updateRoom failed", error);
    return fail("Could not save the class. Please try again.");
  }
}

// Classes are never deleted. Deactivating needs an empty class so students keep a real classroom.
export async function setRoomActive(input: { id: string; active: boolean }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.id)) return fail("Class not found.");

    const { data: room } = await ctx.supabase
      .from("classes")
      .select("id, class_levels(is_active)")
      .eq("id", input.id)
      .eq("school_id", ctx.schoolId)
      .maybeSingle();
    if (!room) return fail("Class not found.");

    if (!input.active) {
      const enrolled = await activeStudentCount(ctx, [input.id]);
      if (enrolled > 0) return fail(`${enrolled} student(s) are still in this class. Move them to another class first.`);
      await endClassTeachers(ctx, [input.id]);
    } else {
      const level = Array.isArray(room.class_levels) ? room.class_levels[0] : room.class_levels;
      if (level && (level as { is_active: boolean }).is_active === false) return fail("Reactivate its level first.");
    }
    const { error } = await ctx.supabase.from("classes").update({ is_active: input.active }).eq("id", input.id).eq("school_id", ctx.schoolId);
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("setRoomActive failed", error);
    return fail("Could not update the class. Please try again.");
  }
}

// One current class teacher per class; the same teacher may look after several classes
export async function assignClassTeacher(input: { classId: string; teacherId: string | null }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.classId)) return fail("Class not found.");
    if (input.teacherId !== null && !UUID.test(input.teacherId)) return fail("Teacher not found.");

    const { data: room } = await ctx.supabase.from("classes").select("is_active").eq("id", input.classId).eq("school_id", ctx.schoolId).maybeSingle();
    if (!room) return fail("Class not found.");
    if (!room.is_active) return fail("Reactivate this class before assigning a class teacher.");
    if (input.teacherId) {
      const { data: teacher } = await ctx.supabase.from("teachers").select("status").eq("id", input.teacherId).eq("school_id", ctx.schoolId).maybeSingle();
      if (!teacher) return fail("Teacher not found.");
      if (teacher.status !== "active") return fail("Only active teachers can be class teachers.");
    }

    const { error } = await ctx.supabase.rpc("assign_class_teacher", { p_class: input.classId, p_teacher: input.teacherId });
    if (error) throw error;
    refresh();
    return { success: true as const };
  } catch (error) {
    console.error("assignClassTeacher failed", error);
    return fail("Could not change the class teacher. Please try again.");
  }
}

export async function moveStudents(input: { studentIds: string[]; toClassId: string }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    const ids = [...new Set((input.studentIds ?? []).filter((id) => UUID.test(id)))];
    if (ids.length === 0) return fail("Choose at least one student.");
    if (ids.length > 200) return fail("Move up to 200 students at a time.");
    if (!UUID.test(input.toClassId)) return fail("Choose a class to move them to.");

    const { data: target } = await ctx.supabase.from("classes").select("is_active").eq("id", input.toClassId).eq("school_id", ctx.schoolId).maybeSingle();
    if (!target) return fail("Class not found.");
    if (!target.is_active) return fail("That class is not active.");

    // The database keeps a history of each student's classes
    const { data, error } = await ctx.supabase
      .from("students")
      .update({ class_id: input.toClassId })
      .in("id", ids)
      .eq("school_id", ctx.schoolId)
      .select("id");
    if (error) {
      console.error("moveStudents failed", error);
      return fail("Could not move the students. Please try again.");
    }
    refresh();
    return { success: true as const, moved: data?.length ?? 0 };
  } catch (error) {
    console.error("moveStudents failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

// Adds subjects to every active arm of a level in one go (nothing is removed)
export async function addSubjectsToLevel(input: { levelId: string; subjectIds: string[] }) {
  try {
    const ctx = await requireSchool();
    if (!ctx) return fail("You are not allowed to do that.");
    if (!UUID.test(input.levelId)) return fail("Level not found.");
    const wanted = [...new Set((input.subjectIds ?? []).filter((id) => UUID.test(id)))];
    if (wanted.length === 0) return fail("Choose at least one subject.");

    const [rooms, subjects] = await Promise.all([
      ctx.supabase.from("classes").select("id").eq("level_id", input.levelId).eq("school_id", ctx.schoolId).eq("is_active", true),
      ctx.supabase.from("subjects").select("id").eq("school_id", ctx.schoolId),
    ]);
    if (rooms.error || subjects.error) return fail("Could not load the classes. Please try again.");
    const roomIds = (rooms.data ?? []).map((r) => r.id as string);
    if (roomIds.length === 0) return fail("This level has no active classes yet.");
    const own = new Set((subjects.data ?? []).map((s) => s.id as string));
    if (!wanted.every((id) => own.has(id))) return fail("Please choose subjects from your school.");

    const { data: existing } = await ctx.supabase.from("class_subjects").select("class_id, subject_id").in("class_id", roomIds);
    const have = new Set((existing ?? []).map((row) => `${row.class_id}:${row.subject_id}`));
    const additions = roomIds.flatMap((class_id) => wanted.filter((subject_id) => !have.has(`${class_id}:${subject_id}`)).map((subject_id) => ({ class_id, subject_id })));
    if (additions.length > 0) {
      const { error } = await ctx.supabase.from("class_subjects").insert(additions);
      if (error) throw error;
    }
    refresh();
    return { success: true as const, added: additions.length };
  } catch (error) {
    console.error("addSubjectsToLevel failed", error);
    return fail("Could not add the subjects. Please try again.");
  }
}
