import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ChevronDown, Layers, School, UserCheck, Users } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { SECTIONS } from "@/app/lib/class-structure";
import { StatCard } from "@/app/components/dashboard/stat-card";
import { AddLevelButton, LevelMenu, StreamMenu } from "@/app/components/dashboard/classes/level-controls";

export const metadata = { title: "Classes" };

type Search = { inactive?: string };

const one = (value: any) => (Array.isArray(value) ? value[0] : value);
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export default async function ClassesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const showInactive = sp.inactive === "1";

  const school = await getSchool();
  if (!school) redirect("/no-access");

  const supabase = await createClient();
  const [levelsRes, streamsRes, roomsRes, teachersRes, countsRes, subjectsRes] = await Promise.all([
    supabase.from("class_levels").select("id, name, section, sort_order, is_active").eq("school_id", school.id),
    supabase.from("class_streams").select("id, level_id, name, is_active").eq("school_id", school.id),
    supabase.from("classes").select("id, class_name, level_id, stream_id, arm, is_active").eq("school_id", school.id),
    supabase.from("class_teachers").select("class_id, teacher_id, teachers(full_name)").eq("school_id", school.id).is("ended_at", null),
    supabase.rpc("class_student_counts"),
    supabase.from("subjects").select("id, subject_name").eq("school_id", school.id),
  ]);
  if (levelsRes.error || streamsRes.error || roomsRes.error || teachersRes.error || countsRes.error || subjectsRes.error) {
    throw new Error("Could not load classes.");
  }

  const counts = new Map(((countsRes.data ?? []) as { class_id: string; students: number }[]).map((c) => [c.class_id, Number(c.students)]));
  const teacherOf = new Map((teachersRes.data ?? []).map((row: any) => [row.class_id as string, { id: row.teacher_id as string, name: (one(row.teachers)?.full_name as string) || "Unnamed teacher" }]));
  const subjects = (subjectsRes.data ?? []).sort((a, b) => a.subject_name.localeCompare(b.subject_name)).map((s) => ({ id: s.id as string, label: s.subject_name as string }));

  const allRooms = roomsRes.data ?? [];
  const activeRooms = allRooms.filter((r) => r.is_active);
  const levels = (levelsRes.data ?? []).filter((l) => showInactive || l.is_active).sort((a, b) => a.sort_order - b.sort_order || natural(a.name, b.name));
  const streams = (streamsRes.data ?? []).filter((s) => showInactive || s.is_active);
  const rooms = showInactive ? allRooms : activeRooms;

  const enrolled = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const classTeachers = new Set(activeRooms.map((r) => teacherOf.get(r.id)?.id).filter(Boolean));
  const withoutTeacher = activeRooms.filter((r) => !teacherOf.has(r.id)).length;

  const roomRow = (r: (typeof allRooms)[number]) => {
    const teacher = teacherOf.get(r.id);
    const n = counts.get(r.id) ?? 0;
    return (
      <li key={r.id}>
        <Link href={`/dashboard/classes/${r.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 hover:bg-slate-50 sm:px-4">
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">
              {r.class_name}
              {!r.is_active && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500">Inactive</span>}
            </p>
            <p className={`truncate text-xs ${teacher || !r.is_active ? "text-slate-500" : "text-amber-600"}`}>
              {teacher ? `Class teacher: ${teacher.name}` : r.is_active ? "No class teacher yet" : "Not in use"}
            </p>
          </div>
          <span className="shrink-0 text-xs text-slate-500 sm:text-sm">{n} {n === 1 ? "student" : "students"}</span>
        </Link>
      </li>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Classes</h1>
          <p className="mt-1 text-sm text-slate-500 sm:text-base">See how your school is organised, and keep each classroom separate.</p>
        </div>
        <AddLevelButton />
      </div>

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        <StatCard title="Class levels" shortTitle="Levels" value={(levelsRes.data ?? []).filter((l) => l.is_active).length} icon={Layers} />
        <StatCard title="Active classes" shortTitle="Classes" value={activeRooms.length} icon={School} />
        <StatCard title="Enrolled students" shortTitle="Students" value={enrolled} icon={Users} />
        <StatCard title="Class teachers" shortTitle="Teachers" value={classTeachers.size} icon={UserCheck} />
        <StatCard title="Classes without a class teacher" shortTitle="No teacher" value={withoutTeacher} icon={AlertTriangle} />
      </section>

      <div className="flex justify-end">
        <Link href={showInactive ? "/dashboard/classes" : "/dashboard/classes?inactive=1"} className="text-sm font-medium text-[var(--brand,#4338ca)] hover:underline">
          {showInactive ? "Hide inactive" : "Show inactive"}
        </Link>
      </div>

      {levels.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center sm:rounded-3xl sm:py-14">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft,#eef2ff)]">
            <Layers size={24} className="text-[var(--brand,#4338ca)]" aria-hidden />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-slate-900">No classes yet</h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Add your first class level, such as Primary 1 or JSS 1, then add arms or streams if you need them.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {SECTIONS.map((section) => {
            const inSection = levels.filter((l) => l.section === section.value);
            if (inSection.length === 0) return null;
            const sectionRooms = rooms.filter((r) => inSection.some((l) => l.id === r.level_id));
            const sectionStudents = sectionRooms.reduce((sum, r) => sum + (counts.get(r.id) ?? 0), 0);
            return (
              <details key={section.value} open className="group/section rounded-2xl border border-slate-200 bg-white shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
                  <div>
                    <h2 className="font-semibold text-slate-900">{section.label}</h2>
                    <p className="text-xs text-slate-500">{`${inSection.length} ${inSection.length === 1 ? "level" : "levels"} \u00b7 ${sectionRooms.length} ${sectionRooms.length === 1 ? "class" : "classes"} \u00b7 ${sectionStudents} ${sectionStudents === 1 ? "student" : "students"}`}</p>
                  </div>
                  <ChevronDown size={20} aria-hidden className="shrink-0 text-slate-400 transition-transform duration-200 group-open/section:rotate-180" />
                </summary>
                <div className="space-y-3 border-t border-slate-100 p-3 sm:p-4">
                  {inSection.map((level) => {
                    const levelRooms = rooms.filter((r) => r.level_id === level.id).sort((a, b) => natural(a.class_name, b.class_name));
                    const levelStreams = streams.filter((s) => s.level_id === level.id).sort((a, b) => natural(a.name, b.name));
                    const plain = levelRooms.filter((r) => !r.stream_id);
                    return (
                      <details key={level.id} open className="group/level rounded-xl border border-slate-200 bg-slate-50/50">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 sm:px-4 [&::-webkit-details-marker]:hidden">
                          <h3 className="font-medium text-slate-900">
                            {level.name}
                            {!level.is_active && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500">Inactive</span>}
                          </h3>
                          <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-400 transition-transform duration-200 group-open/level:rotate-180" />
                        </summary>
                        <div className="space-y-3 p-3 sm:p-4">
                          <LevelMenu
                            level={{ id: level.id, name: level.name, section: level.section, active: level.is_active }}
                            streams={levelStreams.filter((s) => s.is_active).map((s) => ({ id: s.id, name: s.name }))}
                            subjects={subjects}
                            hasRooms={levelRooms.some((r) => r.is_active)}
                          />
                          {levelStreams.map((stream) => (
                            <div key={stream.id} className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-sm font-semibold text-slate-700">
                                  {stream.name}
                                  {!stream.is_active && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500">Inactive</span>}
                                </h4>
                                <StreamMenu stream={{ id: stream.id, name: stream.name, active: stream.is_active }} />
                              </div>
                              {levelRooms.filter((r) => r.stream_id === stream.id).length === 0 ? (
                                <p className="text-xs text-slate-500">No classes in this stream yet. Use Add arm and pick this stream.</p>
                              ) : (
                                <ul className="space-y-2">{levelRooms.filter((r) => r.stream_id === stream.id).map(roomRow)}</ul>
                              )}
                            </div>
                          ))}
                          {plain.length > 0 && <ul className="space-y-2">{plain.map(roomRow)}</ul>}
                          {levelRooms.length === 0 && <p className="text-sm text-slate-500">No classes yet. Use Add arm to create one.</p>}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
