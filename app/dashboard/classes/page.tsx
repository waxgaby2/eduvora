import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ChevronDown, Layers, School, UserCheck, Users } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { SECTIONS, isSenior, roomLabel } from "@/app/lib/class-structure";
import { StatCard } from "@/app/components/dashboard/stat-card";
import { AddClassButton, ClassMenu, ItemMenu } from "@/app/components/dashboard/classes/class-controls";

export const metadata = { title: "Classes" };

type Search = { inactive?: string };

const one = (value: any) => (Array.isArray(value) ? value[0] : value);
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const inactiveBadge = <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500">Inactive</span>;

export default async function ClassesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const showInactive = sp.inactive === "1";

  const school = await getSchool();
  if (!school) redirect("/no-access");

  const supabase = await createClient();
  const [classesRes, armsRes, departmentsRes, teachersRes, countsRes] = await Promise.all([
    supabase.from("classes").select("id, class_name, section, sort_order, is_active").eq("school_id", school.id),
    supabase.from("class_arms").select("id, class_id, name, is_active").eq("school_id", school.id),
    supabase.from("class_departments").select("id, class_id, name, is_active").eq("school_id", school.id),
    supabase.from("class_teachers").select("class_id, arm_id, teacher_id, teachers(full_name)").eq("school_id", school.id).is("ended_at", null),
    supabase.rpc("class_student_counts"),
  ]);
  if (classesRes.error || armsRes.error || departmentsRes.error || teachersRes.error || countsRes.error) {
    throw new Error("Could not load classes.");
  }

  const counts = new Map<string, number>();
  for (const row of (countsRes.data ?? []) as { class_id: string; arm_id: string | null; students: number }[]) {
    counts.set(`${row.class_id}:${row.arm_id ?? ""}`, Number(row.students));
  }
  const classTotal = (classId: string) => [...counts].filter(([key]) => key.startsWith(`${classId}:`)).reduce((sum, [, n]) => sum + n, 0);
  const teacherAt = new Map((teachersRes.data ?? []).map((row: any) => [`${row.class_id}:${row.arm_id ?? ""}`, { id: row.teacher_id as string, name: (one(row.teachers)?.full_name as string) || "Unnamed teacher" }]));

  const allClasses = classesRes.data ?? [];
  const activeClasses = allClasses.filter((c) => c.is_active);
  const shownClasses = (showInactive ? allClasses : activeClasses).sort((a, b) => a.sort_order - b.sort_order || natural(a.class_name, b.class_name));
  const armsOf = (classId: string, includeInactive: boolean) => (armsRes.data ?? []).filter((a) => a.class_id === classId && (includeInactive || a.is_active)).sort((a, b) => natural(a.name, b.name));
  const departmentsOf = (classId: string, includeInactive: boolean) => (departmentsRes.data ?? []).filter((d) => d.class_id === classId && (includeInactive || d.is_active)).sort((a, b) => natural(a.name, b.name));

  // A unit is something that needs a class teacher: each active arm, or the class itself when it has no arms
  const units = activeClasses.flatMap((c) => {
    const arms = armsOf(c.id, false);
    return arms.length > 0 ? arms.map((a) => `${c.id}:${a.id}`) : [`${c.id}:`];
  });
  const withoutTeacher = units.filter((key) => !teacherAt.has(key)).length;
  const distinctTeachers = new Set(units.map((key) => teacherAt.get(key)?.id).filter(Boolean)).size;
  const enrolled = activeClasses.reduce((sum, c) => sum + classTotal(c.id), 0);
  const activeArmCount = activeClasses.reduce((sum, c) => sum + armsOf(c.id, false).length, 0);

  const row = (key: string, href: string, label: string, students: number, inactive?: boolean) => {
    const teacher = teacherAt.get(key);
    return (
      <li key={key}>
        <Link href={href} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 hover:bg-slate-50 sm:px-4">
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{label}{inactive && inactiveBadge}</p>
            <p className={`truncate text-xs ${teacher || inactive ? "text-slate-500" : "text-amber-600"}`}>
              {teacher ? `Class teacher: ${teacher.name}` : inactive ? "Not in use" : "No class teacher yet"}
            </p>
          </div>
          <span className="shrink-0 text-xs text-slate-500 sm:text-sm">{students} {students === 1 ? "student" : "students"}</span>
        </Link>
      </li>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Classes</h1>
          <p className="mt-1 text-sm text-slate-500 sm:text-base">Your classes, with their arms and departments where you use them.</p>
        </div>
        <AddClassButton />
      </div>

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        <StatCard title="Active classes" shortTitle="Classes" value={activeClasses.length} icon={Layers} />
        <StatCard title="Active arms" shortTitle="Arms" value={activeArmCount} icon={School} />
        <StatCard title="Enrolled students" shortTitle="Students" value={enrolled} icon={Users} />
        <StatCard title="Class teachers" shortTitle="Teachers" value={distinctTeachers} icon={UserCheck} />
        <StatCard title="Without a class teacher" shortTitle="No teacher" value={withoutTeacher} icon={AlertTriangle} />
      </section>

      <div className="flex justify-end">
        <Link href={showInactive ? "/dashboard/classes" : "/dashboard/classes?inactive=1"} className="text-sm font-medium text-[var(--brand,#4338ca)] hover:underline">
          {showInactive ? "Hide inactive" : "Show inactive"}
        </Link>
      </div>

      {shownClasses.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center sm:rounded-3xl sm:py-14">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft,#eef2ff)]">
            <Layers size={24} className="text-[var(--brand,#4338ca)]" aria-hidden />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-slate-900">No classes yet</h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Add your first class, such as Primary 1 or JSS 1. Add arms or departments only if you need them.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {SECTIONS.map((section) => {
            const inSection = shownClasses.filter((c) => c.section === section.value);
            if (inSection.length === 0) return null;
            const sectionStudents = inSection.reduce((sum, c) => sum + classTotal(c.id), 0);
            return (
              <details key={section.value} open className="group/section rounded-2xl border border-slate-200 bg-white shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
                  <div>
                    <h2 className="font-semibold text-slate-900">{section.label}</h2>
                    <p className="text-xs text-slate-500">{`${inSection.length} ${inSection.length === 1 ? "class" : "classes"} \u00b7 ${sectionStudents} ${sectionStudents === 1 ? "student" : "students"}`}</p>
                  </div>
                  <ChevronDown size={20} aria-hidden className="shrink-0 text-slate-400 transition-transform duration-200 group-open/section:rotate-180" />
                </summary>
                <div className="space-y-3 border-t border-slate-100 p-3 sm:p-4">
                  {inSection.map((c) => {
                    const arms = armsOf(c.id, showInactive);
                    const departments = departmentsOf(c.id, showInactive);
                    const total = classTotal(c.id);
                    const unplaced = counts.get(`${c.id}:`) ?? 0;
                    const hasActiveArms = armsOf(c.id, false).length > 0;
                    return (
                      <details key={c.id} open className="group/class rounded-xl border border-slate-200 bg-slate-50/50">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 sm:px-4 [&::-webkit-details-marker]:hidden">
                          <h3 className="font-medium text-slate-900">
                            {c.class_name}{!c.is_active && inactiveBadge}
                            <span className="ml-2 text-xs font-normal text-slate-500">{`${total} ${total === 1 ? "student" : "students"}`}</span>
                          </h3>
                          <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-400 transition-transform duration-200 group-open/class:rotate-180" />
                        </summary>
                        <div className="space-y-3 p-3 sm:p-4">
                          <ClassMenu cls={{ id: c.id, name: c.class_name, section: c.section, active: c.is_active }} />

                          {arms.length > 0 ? (
                            <ul className="space-y-2">
                              {arms.map((a) => (
                                <li key={a.id} className="space-y-1">
                                  <ul>{row(`${c.id}:${a.id}`, `/dashboard/classes/${c.id}?arm=${a.id}`, roomLabel(c.class_name, a.name), counts.get(`${c.id}:${a.id}`) ?? 0, !a.is_active)}</ul>
                                  <div className="pl-2"><ItemMenu kind="arm" item={{ id: a.id, name: a.name, active: a.is_active }} /></div>
                                </li>
                              ))}
                              {hasActiveArms && unplaced > 0 && (
                                <li className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                  {unplaced} {unplaced === 1 ? "student is" : "students are"} not placed in an arm yet.{" "}
                                  <Link href={`/dashboard/classes/${c.id}`} className="font-medium underline">Place them</Link>
                                </li>
                              )}
                            </ul>
                          ) : (
                            c.is_active && <ul>{row(`${c.id}:`, `/dashboard/classes/${c.id}`, c.class_name, total)}</ul>
                          )}

                          {isSenior(c.section) && departments.length > 0 && (
                            <div>
                              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">Departments</p>
                              <ul className="flex flex-wrap gap-2">
                                {departments.map((d) => (
                                  <li key={d.id} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700">
                                    {d.name}{!d.is_active && <span className="text-xs text-slate-400">(inactive)</span>}
                                    <ItemMenu kind="department" item={{ id: d.id, name: d.name, active: d.is_active }} />
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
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
