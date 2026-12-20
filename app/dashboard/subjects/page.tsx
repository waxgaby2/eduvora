import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, Library, Search, Users, ArrowUpRight, GraduationCap } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { Chips } from "@/app/components/portal/ui";
import { StatCard } from "@/app/components/dashboard/stat-card";
import { AddClassButton, AddSubjectButton } from "@/app/components/dashboard/subject/add-buttons";
import { ClassSubjectsButton } from "@/app/components/dashboard/subject/checklist-dialogs";

export const metadata = { title: "Subjects" };

type Search = { q?: string; view?: string };

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export default async function SubjectsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const view = sp.view === "classes" ? "classes" : "subjects";
  const q = (sp.q ?? "").trim().slice(0, 60);

  const school = await getSchool();
  if (!school) redirect("/no-access");

  const supabase = await createClient();
  const [subjectsRes, classesRes, linksRes, teachingRes] = await Promise.all([
    supabase.from("subjects").select("id, subject_name").eq("school_id", school.id),
    supabase.from("classes").select("id, class_name, level, stream").eq("school_id", school.id),
    supabase.from("class_subjects").select("class_id, subject_id"),
    supabase.from("teacher_assignments").select("teacher_id, subject_id").eq("school_id", school.id),
  ]);
  if (subjectsRes.error || classesRes.error || linksRes.error || teachingRes.error) {
    throw new Error("Could not load subjects.");
  }

  const subjects = (subjectsRes.data ?? []).sort((a, b) => a.subject_name.localeCompare(b.subject_name));
  const classes = (classesRes.data ?? []).sort((a, b) => natural(a.class_name, b.class_name));
  const links = linksRes.data ?? [];
  const className = new Map(classes.map((c) => [c.id as string, c.class_name as string]));
  const subjectName = new Map(subjects.map((s) => [s.id as string, s.subject_name as string]));

  const classesBySubject = new Map<string, string[]>();
  const subjectsByClass = new Map<string, string[]>();
  for (const link of links) {
    const cName = className.get(link.class_id);
    const sName = subjectName.get(link.subject_id);
    if (!cName || !sName) continue;
    classesBySubject.set(link.subject_id, [...(classesBySubject.get(link.subject_id) ?? []), cName]);
    subjectsByClass.set(link.class_id, [...(subjectsByClass.get(link.class_id) ?? []), link.subject_id]);
  }

  const teachersBySubject = new Map<string, Set<string>>();
  for (const row of teachingRes.data ?? []) {
    teachersBySubject.set(row.subject_id, (teachersBySubject.get(row.subject_id) ?? new Set()).add(row.teacher_id as string));
  }

  const shown = q ? subjects.filter((s) => s.subject_name.toLowerCase().includes(q.toLowerCase())) : subjects;
  const tab = (name: "subjects" | "classes", label: string) => (
    <Link
      href={`/dashboard/subjects${name === "classes" ? "?view=classes" : ""}`}
      aria-current={view === name ? "page" : undefined}
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${view === name ? "bg-white text-[var(--brand)] shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:bg-white/70 hover:text-slate-800"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand)]">Academic setup</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Subjects & classes</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">Organise what each class learns and keep teaching assignments in one place.</p>
        </div>
        {view === "classes" ? <AddClassButton /> : <AddSubjectButton />}
      </header>

      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <StatCard title="Subjects" value={subjects.length} icon={Library} />
        <StatCard title="Classes offering subjects" shortTitle="Classes" value={new Set(links.map((l) => l.class_id)).size} icon={BookOpen} />
        <StatCard title="Teacher assignments" shortTitle="Assignments" value={(teachingRes.data ?? []).length} icon={Users} />
      </section>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <nav aria-label="Subjects views" className="inline-flex w-fit gap-1 rounded-2xl bg-slate-100 p-1">
          {tab("subjects", `Subjects · ${subjects.length}`)}
          {tab("classes", `Classes · ${classes.length}`)}
        </nav>
        {view === "subjects" && subjects.length > 0 && (
          <form method="get" role="search" className="flex w-full gap-2 sm:max-w-md">
            <div className="relative min-w-0 flex-1">
              <Search size={17} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input name="q" defaultValue={q} aria-label="Search subjects" placeholder="Find a subject..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[var(--brand)] focus:bg-white focus:ring-4 focus:ring-[var(--brand-soft)]" />
            </div>
            <button type="submit" className="rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700">Search</button>
            {q && <Link href="/dashboard/subjects" className="flex items-center rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50">Clear</Link>}
          </form>
        )}
      </div>

      {view === "subjects" ? (
        subjects.length === 0 ? (
          <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]"><Library size={25} /></div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Start with your subjects</h2>
            <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">Add each subject once, then choose which classes offer it. You can assign teachers afterwards.</p>
            <div className="mt-5"><AddSubjectButton /></div>
          </div>
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-500">No subjects match “{q}”. Try another search.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {shown.map((s) => {
              const offered = (classesBySubject.get(s.id) ?? []).sort(natural);
              const teacherCount = teachersBySubject.get(s.id)?.size ?? 0;
              return (
                <li key={s.id}>
                  <Link href={`/dashboard/subjects/${s.id}`} className="group block h-full rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[var(--brand)] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]"><BookOpen size={19} /></span>
                        <div className="min-w-0">
                          <h2 className="truncate font-bold text-slate-900">{s.subject_name}</h2>
                          <p className="mt-0.5 text-xs text-slate-400">{offered.length} {offered.length === 1 ? "class" : "classes"} offering</p>
                        </div>
                      </div>
                      <ArrowUpRight size={17} className="shrink-0 text-slate-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--brand)]" />
                    </div>
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-500">Classes</span>
                        <span className="text-slate-400">{teacherCount} {teacherCount === 1 ? "teacher" : "teachers"}</span>
                      </div>
                      <Chips items={offered.slice(0, 4)} empty="Not assigned to a class yet" />
                      {offered.length > 4 && <p className="mt-2 text-xs text-slate-400">+{offered.length - 4} more</p>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )
      ) : classes.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <GraduationCap size={28} className="mx-auto text-slate-400" />
          <h2 className="mt-3 font-bold text-slate-900">No classes created yet</h2>
          <p className="mt-1 text-sm text-slate-500">Add a class and optionally choose a stream such as Science, Arts or Commercial.</p>
          <div className="mt-5"><AddClassButton /></div>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {classes.map((c) => {
            const ids = subjectsByClass.get(c.id) ?? [];
            const names = ids.map((id) => subjectName.get(id) as string).sort();
            return (
              <li key={c.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-[var(--brand)] hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600"><GraduationCap size={20} /></span>
                    <div className="min-w-0">
                      <h2 className="font-bold text-slate-900">{c.class_name}</h2>
                      {(c.level || c.stream) && <p className="mt-0.5 text-xs text-slate-400">{[c.level, c.stream].filter(Boolean).join(" · ")}</p>}
                    </div>
                  </div>
                  <ClassSubjectsButton classId={c.id} className={c.class_name} subjects={subjects.map((s) => ({ id: s.id, label: s.subject_name }))} selected={ids} />
                </div>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="mb-2 text-xs font-semibold text-slate-500">{names.length} {names.length === 1 ? "subject" : "subjects"}</p>
                  <Chips items={names} empty="No subjects added to this class yet" />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
