import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { sectionLabel } from "@/app/lib/class-structure";
import { Card, Chips, Detail } from "@/app/components/portal/ui";
import { fmtDate } from "@/app/components/dashboard/student/student-ui";
import { ClassActions } from "@/app/components/dashboard/classes/class-actions";
import { ClassSubjectsButton } from "@/app/components/dashboard/subject/checklist-dialogs";

export const metadata = { title: "Class" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (value: any) => (Array.isArray(value) ? value[0] : value);

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Filtering by the verified school means another school's class simply is not found
  const supabase = await createClient();
  const { data: room, error } = await supabase
    .from("classes")
    .select("id, class_name, arm, level_id, stream_id, is_active, class_levels(name, section), class_streams(name)")
    .eq("id", id)
    .eq("school_id", school.id)
    .maybeSingle();
  if (error) throw new Error("Could not load this class.");
  if (!room) notFound();

  const [streamsRes, teacherRows, studentsRes, linksRes, subjectsRes, teachersRes] = await Promise.all([
    supabase.from("class_streams").select("id, name").eq("level_id", room.level_id).eq("is_active", true),
    supabase.from("class_teachers").select("teacher_id, started_at, ended_at, teachers(full_name)").eq("class_id", id).order("started_at", { ascending: false }),
    supabase.from("students").select("id, full_name, student_id", { count: "exact" }).eq("class_id", id).eq("status", "active").order("full_name").limit(200),
    supabase.from("class_subjects").select("subject_id, subjects(subject_name)").eq("class_id", id),
    supabase.from("subjects").select("id, subject_name").eq("school_id", school.id),
    supabase.from("teachers").select("id, full_name").eq("school_id", school.id).eq("status", "active"),
  ]);
  if (streamsRes.error || teacherRows.error || studentsRes.error || linksRes.error || subjectsRes.error || teachersRes.error) {
    throw new Error("Could not load this class.");
  }

  const level = one(room.class_levels) as { name: string; section: string };
  const stream = one(room.class_streams) as { name: string } | undefined;
  const history = (teacherRows.data ?? []) as any[];
  const current = history.find((row) => !row.ended_at);
  const previous = history.filter((row) => row.ended_at);
  const nameOf = (row: any) => (one(row.teachers)?.full_name as string) || "Unnamed teacher";
  const students = (studentsRes.data ?? []).map((s) => ({ id: s.id as string, name: (s.full_name as string) || "Unnamed student", admission: s.student_id as string }));
  const subjectIds = (linksRes.data ?? []).map((row: any) => row.subject_id as string);
  const subjectNames = (linksRes.data ?? []).map((row: any) => one(row.subjects)?.subject_name as string).filter(Boolean).sort();
  const total = studentsRes.count ?? students.length;

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-6">
      <Link href="/dashboard/classes" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} aria-hidden /> All classes
      </Link>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {room.class_name}
            {!room.is_active && <span className="ml-3 rounded-full bg-slate-100 px-2.5 py-1 align-middle text-xs font-medium text-slate-600">Inactive</span>}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{[sectionLabel(level.section), level.name, stream?.name].filter(Boolean).join(" \u203a ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ClassActions
            room={{ id: room.id, name: room.class_name, arm: room.arm ?? "", streamId: room.stream_id ?? "", active: room.is_active }}
            streams={(streamsRes.data ?? []).map((s) => ({ id: s.id as string, name: s.name as string }))}
            teachers={(teachersRes.data ?? []).map((t) => ({ id: t.id as string, name: (t.full_name as string) || "Unnamed teacher" })).sort((a, b) => a.name.localeCompare(b.name))}
            currentTeacherId={current?.teacher_id ?? ""}
            students={students.map((s) => ({ id: s.id, name: s.name }))}
          />
          {room.is_active && (
            <ClassSubjectsButton
              classId={room.id}
              className={room.class_name}
              subjects={(subjectsRes.data ?? []).sort((a, b) => a.subject_name.localeCompare(b.subject_name)).map((s) => ({ id: s.id as string, label: s.subject_name as string }))}
              selected={subjectIds}
            />
          )}
        </div>
      </section>

      <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
        <Card title="Class details">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Class name" value={room.class_name} />
            <Detail label="Class level" value={level.name} />
            <Detail label="School section" value={sectionLabel(level.section)} />
            <Detail label="Stream" value={stream?.name} />
            <Detail label="Arm" value={room.arm} />
            <Detail label="Academic session" value="Not set up yet" />
          </dl>
        </Card>

        <Card title="Class teacher">
          {current ? (
            <>
              <p className="font-medium text-slate-900">{nameOf(current)}</p>
              <p className="mt-1 text-sm text-slate-500">{`Since ${fmtDate(current.started_at)}`}</p>
            </>
          ) : (
            <p className="text-sm text-amber-700">No class teacher yet. Use Class teacher above to choose one.</p>
          )}
          {previous.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Previous class teachers</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                {previous.map((row, i) => (
                  <li key={i}>{`${nameOf(row)} \u00b7 ${fmtDate(row.started_at)} to ${fmtDate(row.ended_at)}`}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <div className="md:col-span-2">
          <Card title="Subjects">
            <Chips items={subjectNames} empty="No subjects yet. Use Manage subjects above." />
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card title={`Enrolled students (${total})`}>
            {students.length === 0 ? (
              <p className="text-sm text-slate-500">No active students in this class yet.</p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <li key={s.id}>
                      <Link href={`/dashboard/students/${s.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                        <span className="min-w-0 truncate font-medium text-slate-900">{s.name}</span>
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
