import Link from "next/link";
import { GraduationCap, Users, BookOpen, ClipboardCheck, ArrowUpRight, Calendar } from "lucide-react";
import { redirect } from "next/navigation";
import { QuickAccess } from "../components/dashboard/school/quickaccess";
import Greeting from "../components/dashboard/greeting";
import { createClient } from "../lib/supabase/server";
import { getSchool } from "../lib/db/schooldata";

export default async function DashboardPage() {
  const school = await getSchool();
  if (!school) redirect("/no-access");

  const supabase = await createClient();
  const [students, classes, teachers] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("school_id", school.id),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("school_id", school.id),
    supabase.from("teachers").select("id", { count: "exact", head: true }).eq("school_id", school.id),
  ]);
  if (students.error || classes.error || teachers.error) {
    throw new Error("Could not load your dashboard.");
  }

  const stats = [
    { title: "Total students", value: students.count ?? 0, icon: GraduationCap, note: "Enrolled learners", href: "/dashboard/students" },
    { title: "Teaching staff", value: teachers.count ?? school.teacher_counter ?? 0, icon: Users, note: "Registered teachers", href: "/dashboard/teachers" },
    { title: "Classes", value: classes.count ?? 0, icon: BookOpen, note: "Academic groups", href: "/dashboard/subjects?view=classes" },
    { title: "Attendance", value: "Coming soon", icon: ClipboardCheck, note: "Attendance tracking", href: null },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="relative isolate overflow-hidden rounded-3xl border border-[var(--brand-soft)] bg-white px-5 py-6 shadow-sm sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full bg-[var(--brand-soft)] blur-3xl" />
        <div className="pointer-events-none absolute bottom-[-90px] right-1/4 -z-10 h-48 w-48 rounded-full bg-slate-100 blur-3xl" />
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Greeting />
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{school.school_name}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 sm:text-base">A clear view of your school, your people and the work ahead.</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">School code</p>
            <p className="mt-1 font-mono text-lg font-semibold tracking-wider text-slate-800">{school.school_code}</p>
          </div>
        </div>
      </section>

      <section aria-label="School statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {stats.map(({ title, value, icon: Icon, note, href }) => {
          const content = (
            <div className="group h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[var(--brand)] hover:shadow-md sm:rounded-3xl sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] ring-1 ring-[var(--brand-soft)] sm:h-11 sm:w-11">
                  <Icon size={20} aria-hidden />
                </div>
                {href && <ArrowUpRight size={17} className="text-slate-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--brand)]" aria-hidden />}
              </div>
              <p className="mt-5 text-xs font-medium text-slate-500 sm:text-sm">{title}</p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{value}</p>
              <p className="mt-1 text-xs text-slate-400">{note}</p>
            </div>
          );
          return <div key={title}>{href ? <Link href={href} className="block h-full rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]">{content}</Link> : content}</div>;
        })}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">Upcoming events</h2>
              <p className="mt-1 text-sm text-slate-500">Important dates and activities on your school calendar.</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-500">CALENDAR</span>
          </div>
          <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-8 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200"><Calendar size={20} /></div>
            <p className="mt-3 text-sm font-semibold text-slate-700">No upcoming events</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">School events, examination dates, meetings and holidays will appear here when added to your calendar.</p>
          </div>
        </div>
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">Quick access</h2>
            <p className="mt-1 text-sm text-slate-500">Get to the tasks you use most.</p>
          </div>
          <QuickAccess schoolId={school.id} />
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">Upcoming classes</h2>
            <p className="mt-1 text-sm text-slate-500">Your timetable will make this space useful for daily planning.</p>
          </div>
          <span className="mt-2 inline-flex w-fit rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 sm:mt-0">Timetable coming soon</span>
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-4 text-sm text-slate-500">
          <BookOpen size={18} className="shrink-0 text-slate-400" />
          Class schedules will appear here when timetable management is available.
        </div>
      </section>
    </div>
  );
}
