import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { isSenior, roomLabel, sectionLabel } from "@/app/lib/class-structure";
import { Card, Chips, Detail } from "@/app/components/portal/ui";
import { fmtDate } from "@/app/components/dashboard/student/student-ui";
import { ClassActions } from "@/app/components/dashboard/classes/class-actions";
import { ClassMenu } from "@/app/components/dashboard/classes/class-controls";
import { ClassSubjectsButton } from "@/app/components/dashboard/subject/checklist-dialogs";

export const metadata = { title: "Class" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (value: any) => (Array.isArray(value) ? value[0] : value);

export default async function ClassPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ arm?: string }> }) {
  const { id } = await params;
  const { arm: armParam } = await searchParams;
  if (!UUID.test(id) || (armParam && !UUID.test(armParam))) notFound();

  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Filtering by the verified school means another school's class simply is not found
  const supabase = await createClient();
  const { data: cls, error } = await supabase
    .from("classes")
    .select("id, class_name, section, is_active")
    .eq("id", id)
    .eq("school_id", school.id)
    .maybeSingle();
  if (error) throw new Error("Could not load this class.");
  if (!cls) notFound();

  const [armsRes, departmentsRes, teacherRows, linksRes, subjectsRes, teachersRes, csdRes] = await Promise.all([
    supabase.from("class_arms").select("id, name, is_active").eq("class_id", id),
    supabase.from("class_departments").select("id, name, is_active").eq("class_id", id),
    supabase.from("class_teachers").select("arm_id, teacher_id, started_at, ended_at, teachers(full_name)").eq("class_id", id).order("started_at", { ascending: false }),
    supabase.from("class_subjects").select("id, subject_id, subjects(subject_name)").eq("class_id", id),
    supabase.from("subjects").select("id, subject_name").eq("school_id", school.id),
    supabase.from("teachers").select("id, full_name").eq("school_id", school.id).eq("status", "active"),
    supabase.from("class_subject_departments").select("class_subject_id, department_id").eq("class_id", id),
  ]);
  if (armsRes.error || departmentsRes.error || teacherRows.error || linksRes.error || subjectsRes.error || teachersRes.error || csdRes.error) {
    throw new Error("Could not load this class.");
  }

  const arms = (armsRes.data ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const activeArms = arms.filter((a) => a.is_active);
  const departments = (departmentsRes.data ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const activeDepartments = departments.filter((d) => d.is_active);
  const arm = armParam ? arms.find((a) => a.id === armParam) : undefined;
  if (armParam && !arm) notFound();

  let studentQuery = supabase
    .from("students")
    .select("id, full_name, student_id, arm_id, department_id", { count: "exact" })
    .eq("class_id", id)
    .eq("status", "active");
  if (arm) studentQuery = studentQuery.eq("arm_id", arm.id);
  const studentsRes = await studentQuery.order("full_name").limit(200);
  if (studentsRes.error) throw new Error("Could not load this class.");

  const nameOf = (row: any) => (one(row.teachers)?.full_name as string) || "Unnamed teacher";
  const currentFor = (armId: string | null) => (teacherRows.data ?? []).find((row: any) => !row.ended_at && (row.arm_id ?? null) === armId);
  const classTeachers: Record<string, string> = {};
  for (const row of (teacherRows.data ?? []) as any[]) if (!row.ended_at) classTeachers[row.arm_id ?? ""] = row.teacher_id;
  const history = ((teacherRows.data ?? []) as any[]).filter((row) => row.ended_at && (!arm || row.arm_id === arm.id));

  const armName = new Map(arms.map((a) => [a.id as string, a.name as string]));
  const departmentName = new Map(departments.map((d) => [d.id as string, d.name as string]));
  const students = (studentsRes.data ?? []).map((s) => ({
    id: s.id as string,
    name: (s.full_name as string) || "Unnamed student",
    admission: s.student_id as string,
    arm: s.arm_id ? armName.get(s.arm_id) : undefined,
    department: s.department_id ? departmentName.get(s.department_id) : undefined,
  }));
  const total = studentsRes.count ?? students.length;

  const subjectRows = (linksRes.data ?? []).map((row: any) => ({
    id: row.subject_id as string,
    label: one(row.subjects)?.subject_name as string,
    departmentIds: (csdRes.data ?? []).filter((d) => d.class_subject_id === row.id).map((d) => d.department_id as string),
  })).filter((s) => s.label).sort((a, b) => a.label.localeCompare(b.label));
  const subjectLabel = (s: (typeof subjectRows)[number]) => s.departmentIds.length ? `${s.label} (${s.departmentIds.map((d) => departmentName.get(d)).filter(Boolean).join(", ")})` : s.label;

  const title = arm ? roomLabel(cls.class_name, arm.name) : cls.class_name;
  const teacherNow = currentFor(arm?.id ?? null);
  const hasArms = activeArms.length > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-6">
      <Link href="/dashboard/classes" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} aria-hidden /> All classes
      </Link>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {title}
            {!cls.is_active && <span className="ml-3 rounded-full bg-slate-100 px-2.5 py-1 align-middle text-xs font-medium text-slate-600">Inactive</span>}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{[sectionLabel(cls.section), cls.class_name, arm && `Arm ${arm.name}`].filter(Boolean).join(" \u203a ")}</p>
        </div>

        {hasArms && (
          <nav aria-label="Arms" className="flex flex-wrap gap-2">
            <Link href={`/dashboard/classes/${id}`} aria-current={!arm ? "page" : undefined} className={`rounded-xl px-3 py-1.5 text-sm font-medium ${!arm ? "bg-[var(--brand-soft,#eef2ff)] text-[var(--brand,#4338ca)]" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>All arms</Link>
            {activeArms.map((a) => (
              <Link key={a.id} href={`/dashboard/classes/${id}?arm=${a.id}`} aria-current={arm?.id === a.id ? "page" : undefined} className={`rounded-xl px-3 py-1.5 text-sm font-medium ${arm?.id === a.id ? "bg-[var(--brand-soft,#eef2ff)] text-[var(--brand,#4338ca)]" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{roomLabel(cls.class_name, a.name)}</Link>
            ))}
          </nav>
        )}

        <div className="space-y-3">
          <ClassActions
            cls={{ id: cls.id, name: cls.class_name, active: cls.is_active }}
            arms={activeArms.map((a) => ({ id: a.id, name: a.name }))}
            departments={isSenior(cls.section) ? activeDepartments.map((d) => ({ id: d.id, name: d.name })) : []}
            teachers={(teachersRes.data ?? []).map((t) => ({ id: t.id as string, name: (t.full_name as string) || "Unnamed teacher" })).sort((a, b) => a.name.localeCompare(b.name))}
            classTeachers={classTeachers}
            students={students.map((s) => ({ id: s.id, name: s.name }))}
            subjects={subjectRows}
          />
          <div className="flex flex-wrap gap-2">
            {cls.is_active && (
              <ClassSubjectsButton
                classId={cls.id}
                className={cls.class_name}
                subjects={(subjectsRes.data ?? []).sort((a, b) => a.subject_name.localeCompare(b.subject_name)).map((s) => ({ id: s.id as string, label: s.subject_name as string }))}
                selected={subjectRows.map((s) => s.id)}
              />
            )}
            <ClassMenu cls={{ id: cls.id, name: cls.class_name, section: cls.section, active: cls.is_active }} />
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
        <Card title="Class details">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Class" value={cls.class_name} />
            <Detail label="School section" value={sectionLabel(cls.section)} />
            <Detail label="Arm" value={arm ? arm.name : hasArms ? `${activeArms.length} arms` : "No arms"} />
            <Detail label="Departments" value={isSenior(cls.section) ? (activeDepartments.map((d) => d.name).join(", ") || "None") : undefined} />
            <Detail label="Enrolled students" value={String(total)} />
            <Detail label="Academic session" value="Not set up yet" />
          </dl>
        </Card>

        <Card title="Class teacher">
          {hasArms && !arm ? (
            <ul className="space-y-2 text-sm">
              {activeArms.map((a) => {
                const row = currentFor(a.id);
                return (
                  <li key={a.id} className="flex justify-between gap-3">
                    <span className="text-slate-500">{roomLabel(cls.class_name, a.name)}</span>
                    <span className={row ? "font-medium text-slate-900" : "text-amber-700"}>{row ? nameOf(row) : "No class teacher"}</span>
                  </li>
                );
              })}
            </ul>
          ) : teacherNow ? (
            <>
              <p className="font-medium text-slate-900">{nameOf(teacherNow)}</p>
              <p className="mt-1 text-sm text-slate-500">{`Since ${fmtDate((teacherNow as any).started_at)}`}</p>
            </>
          ) : (
            <p className="text-sm text-amber-700">No class teacher yet. Use Class teacher above to choose one.</p>
          )}
          {history.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Previous class teachers</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                {history.map((row: any, i: number) => (
                  <li key={i}>{`${nameOf(row)}${row.arm_id ? ` (${armName.get(row.arm_id) ?? "arm"})` : ""} \u00b7 ${fmtDate(row.started_at)} to ${fmtDate(row.ended_at)}`}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <div className="md:col-span-2">
          <Card title="Subjects">
            <Chips items={subjectRows.map(subjectLabel)} empty="No subjects yet. Use Manage subjects above." />
            {hasArms && subjectRows.length > 0 && <p className="mt-3 text-xs text-slate-500">Subjects belong to the class, so every arm takes them. Teachers can be assigned per arm from the Subjects page.</p>}
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card title={`Enrolled students (${total})`}>
            {students.length === 0 ? (
              <p className="text-sm text-slate-500">No active students here yet.</p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <li key={s.id}>
                      <Link href={`/dashboard/students/${s.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-slate-900">{s.name}</span>
                          {(s.arm || s.department) && <span className="block truncate text-xs text-slate-500">{[s.arm && `Arm ${s.arm}`, s.department].filter(Boolean).join(" \u00b7 ")}</span>}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-slate-500">{s.admission}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {total > students.length && <p className="mt-3 text-xs text-slate-500">{`Showing the first ${students.length} of ${total}.`}</p>}
              </>
            )}
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card title="Attendance">
            <p className="text-sm text-slate-500">Class attendance is not available yet.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
