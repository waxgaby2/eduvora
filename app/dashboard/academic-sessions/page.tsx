import { redirect } from "next/navigation";
import { CalendarDays, Clock3, GraduationCap } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { StatCard } from "@/app/components/dashboard/stat-card";
import { AddTermButton, CreateSessionButton, SessionDetailsActions, TermActions } from "@/app/components/dashboard/academic-sessions/session-controls";

export const metadata = { title: "Academic sessions" };

type Session = {
  id: string; name: string; status: "planned" | "active" | "completed";
  planned_start_date: string | null; planned_end_date: string | null;
  actual_started_at: string | null; actual_ended_at: string | null;
};
type Term = {
  id: string; session_id: string; name: string; term_number: number;
  status: "planned" | "active" | "completed";
  planned_start_date: string | null; planned_end_date: string | null;
  actual_started_at: string | null; actual_ended_at: string | null;
};

const formatDate = (value: string | null) => value
  ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
  : "Not recorded";
const plannedRange = (start: string | null, end: string | null) =>
  start || end ? `${start ? new Date(start+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}) : "Not set"} – ${end ? new Date(end+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}) : "Not set"}` : "Planned dates not set";
const badge = { planned: "bg-slate-100 text-slate-600", active: "bg-emerald-50 text-emerald-700", completed: "bg-blue-50 text-blue-700" };

export default async function AcademicSessionsPage() {
  const school = await getSchool();
  if (!school) redirect("/no-access");
  const supabase = await createClient();
  const [sessionsResult, termsResult] = await Promise.all([
    supabase.from("academic_sessions").select("id,name,status,planned_start_date,planned_end_date,actual_started_at,actual_ended_at").eq("school_id",school.id).order("created_at",{ascending:false}),
    supabase.from("academic_terms").select("id,session_id,name,term_number,status,planned_start_date,planned_end_date,actual_started_at,actual_ended_at").eq("school_id",school.id).order("term_number",{ascending:true}),
  ]);
  if (sessionsResult.error || termsResult.error) throw new Error("Could not load academic sessions.");
  const sessions = (sessionsResult.data ?? []) as Session[];
  const terms = (termsResult.data ?? []) as Term[];
  const termsBySession = new Map<string,Term[]>();
  for (const term of terms) termsBySession.set(term.session_id,[...(termsBySession.get(term.session_id)??[]),term]);
  const active = sessions.find(s=>s.status==="active");
  const activeTerm = terms.find(t=>t.status==="active");

  return <div className="space-y-6 sm:space-y-8">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand)]">Academic setup</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Academic sessions</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">Set up school years, organise their terms and control when each period officially begins and ends.</p>
      </div>
      {sessions.length > 0 && <CreateSessionButton/>}
    </header>
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      <StatCard title="Total sessions" value={sessions.length} icon={CalendarDays}/>
      <StatCard title="Active session" value={active?.name ?? "None"} icon={GraduationCap}/>
      <StatCard title="Active term" value={activeTerm?.name ?? "None"} icon={Clock3}/>
    </section>
    {active && !activeTerm && <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><span className="font-semibold">{active.name} is active, but no term is currently running.</span> This is allowed during holidays or breaks. Start a term when the school is ready.</div>}
    {sessions.length === 0 ? <section className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]"><CalendarDays size={25}/></div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">Create your first academic session</h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">Start by creating a session such as 2026/2027. Ekomee will add three planned terms that you can customise before the session begins.</p>
      <div className="mt-5 flex justify-center"><CreateSessionButton/></div>
    </section> : <section className="space-y-4">
      {sessions.map(session=>{
        const sessionTerms = termsBySession.get(session.id) ?? [];
        return <article key={session.id} className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-slate-950 sm:text-xl">{session.name}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${badge[session.status]}`}>{session.status}</span></div>
                <p className="mt-2 text-sm text-slate-500">Planned: {plannedRange(session.planned_start_date,session.planned_end_date)}</p>
                {session.actual_started_at && <p className="mt-1 text-xs text-slate-400">Started: {formatDate(session.actual_started_at)}</p>}
                {session.actual_ended_at && <p className="mt-1 text-xs text-slate-400">Completed: {formatDate(session.actual_ended_at)}</p>}
              </div>
              <SessionDetailsActions session={session} hasActiveTerm={sessionTerms.some(term=>term.status==="active")} anotherSessionActive={!!active && active.id !== session.id}/>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <div><p className="text-sm font-semibold text-slate-800">Terms</p><p className="text-xs text-slate-500">{sessionTerms.length} {sessionTerms.length===1?"term":"terms"} in this session</p></div>
              {session.status!=="completed" && <AddTermButton session={session}/>}
            </div>
          </div>
          {sessionTerms.length===0 ? <p className="px-5 py-6 text-sm text-slate-500">No terms have been added to this session yet.</p> : <ol className="divide-y divide-slate-100">
            {sessionTerms.map(term=><li key={term.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600">{term.term_number}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-800">{term.name}</h3><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${badge[term.status]}`}>{term.status}</span></div>
                  <p className="mt-1 text-xs text-slate-500">Planned: {plannedRange(term.planned_start_date,term.planned_end_date)}</p>
                  {term.actual_started_at && <p className="mt-1 text-xs text-slate-400">Started: {formatDate(term.actual_started_at)}</p>}
                  {term.actual_ended_at && <p className="mt-1 text-xs text-slate-400">Ended: {formatDate(term.actual_ended_at)}</p>}
                </div>
              </div>
              <TermActions session={session} term={term} hasActiveTerm={sessionTerms.some(item=>item.status==="active")}/>
            </li>)}
          </ol>}
        </article>
      })}
    </section>}
    <p className="text-xs leading-5 text-slate-400">Planned dates are for scheduling only. Session and term status changes happen when a school administrator performs them; dates passing will not change status automatically.</p>
  </div>;
}
