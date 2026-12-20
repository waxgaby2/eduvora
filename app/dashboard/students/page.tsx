import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap, User, UserPlus, Users } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { Avatar, StatusBadge, cap, fmtDate } from "@/app/components/dashboard/student/student-ui";
import { StatCard } from "@/app/components/dashboard/stat-card";
import { StudentFilters } from "@/app/components/dashboard/student/students-filters";
import { AddStudentButton } from "@/app/components/dashboard/student/add-student-button";

export const metadata = { title: "Students" };

const PAGE_SIZE = 10;

type Search = { q?: string; class?: string; gender?: string; status?: string; page?: string };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Everything from the address bar is cleaned before use (letters incl. accents, digits, space, ' . -)
  const q = (sp.q ?? "")
    .replace(/[^A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF '.\-]/g, "")
    .trim()
    .slice(0, 60);
  const gender = sp.gender === "male" || sp.gender === "female" ? sp.gender : "";
  const status = sp.status === "active" || sp.status === "inactive" ? sp.status : "";
  const className = (sp.class ?? "").slice(0, 80);
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const count = () =>
    supabase.from("students").select("id", { count: "exact", head: true }).eq("school_id", school.id);

  let list = supabase
    .from("students")
    .select("id, full_name, student_id, class_name, gender, status, created_at", { count: "exact" })
    .eq("school_id", school.id);
  if (q) list = list.or(`full_name.ilike.%${q}%,student_id.ilike.%${q}%`);
  if (className) list = list.eq("class_name", className);
  if (gender) list = list.eq("gender", gender);
  if (status) list = list.eq("status", status);
  list = list.order("created_at", { ascending: false }).order("id").range(from, from + PAGE_SIZE - 1);

  const [total, male, female, recent, classRows, rows] = await Promise.all([
    count(),
    count().eq("gender", "male"),
    count().eq("gender", "female"),
    count().gte("created_at", since),
    supabase.from("classes").select("class_name").eq("school_id", school.id),
    list,
  ]);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (className) params.set("class", className);
  if (gender) params.set("gender", gender);
  if (status) params.set("status", status);
  const href = (target: number) => {
    const next = new URLSearchParams(params);
    if (target > 1) next.set("page", String(target));
    return `/dashboard/students${next.toString() ? `?${next}` : ""}`;
  };

  // A page number beyond the results goes back to page 1
  if (rows.error?.code === "PGRST103" && page > 1) redirect(href(1));
  if (total.error || male.error || female.error || recent.error || classRows.error || rows.error) {
    throw new Error("Could not load students.");
  }

  const students = rows.data ?? [];
  const matches = rows.count ?? 0;
  const pages = Math.max(1, Math.ceil(matches / PAGE_SIZE));
  const classes = (classRows.data ?? [])
    .map((c) => c.class_name as string)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Students</h1>
          <p className="mt-1 text-sm text-slate-500 sm:text-base">Manage every student in your school.</p>
        </div>
        <AddStudentButton schoolId={school.id} />
      </div>

      <section className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4 lg:gap-6">
        <StatCard title="Total students" shortTitle="Total" value={total.count ?? 0} icon={Users} />
        <StatCard title="Male students" shortTitle="Male" value={male.count ?? 0} icon={User} />
        <StatCard title="Female students" shortTitle="Female" value={female.count ?? 0} icon={User} />
        <StatCard title="Registered in last 30 days" shortTitle="New (30 days)" value={recent.count ?? 0} icon={UserPlus} />
      </section>

      {(total.count ?? 0) === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center sm:rounded-3xl sm:py-14">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft,#eef2ff)]">
            <GraduationCap size={24} className="text-[var(--brand,#4338ca)]" aria-hidden />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-slate-900">No students yet</h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Register your first student to start building your school directory.</p>
        </div>
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
          <StudentFilters classes={classes} initial={{ q, class: className, gender, status }} />

          {students.length === 0 ? (
            <div className="py-10 text-center">
              <h2 className="font-semibold text-slate-900">No students match your search</h2>
              <p className="mt-1 text-sm text-slate-500">Try a different name, admission number or filter.</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th scope="col" className="py-3 pr-4 font-medium">Student</th>
                      <th scope="col" className="px-4 py-3 font-medium">Admission no.</th>
                      <th scope="col" className="px-4 py-3 font-medium">Class</th>
                      <th scope="col" className="px-4 py-3 font-medium">Gender</th>
                      <th scope="col" className="px-4 py-3 font-medium">Registered</th>
                      <th scope="col" className="px-4 py-3 font-medium">Status</th>
                      <th scope="col" className="py-3 pl-4 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/60">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <Avatar name={s.full_name} />
                            <span className="font-medium text-slate-900">{s.full_name || "Unnamed"}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">{s.student_id}</td>
                        <td className="px-4 py-3 text-slate-600">{s.class_name}</td>
                        <td className="px-4 py-3 text-slate-600">{cap(s.gender)}</td>
                        <td className="px-4 py-3 text-slate-600">{fmtDate(s.created_at)}</td>
                        <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                        <td className="py-3 pl-4 text-right">
                          <Link href={`/dashboard/students/${s.id}`} className="font-medium text-[var(--brand,#4338ca)] hover:underline">View</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-2 md:hidden">
                {students.map((s) => (
                  <li key={s.id}>
                    <Link href={`/dashboard/students/${s.id}`} className="block rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={s.full_name} size={36} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">{s.full_name || "Unnamed"}</p>
                            <p className="truncate font-mono text-xs text-slate-500">{s.student_id}</p>
                          </div>
                        </div>
                        <StatusBadge status={s.status} />
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        {`${s.class_name} \u00b7 ${cap(s.gender)} \u00b7 ${fmtDate(s.created_at)}`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>

              <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row">
                <p className="text-sm text-slate-500">{`Showing ${from + 1}\u2013${from + students.length} of ${matches}`}</p>
                <div className="flex items-center gap-2">
                  {page > 1 ? (
                    <Link href={href(page - 1)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Previous</Link>
                  ) : (
                    <span aria-disabled="true" className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-300">Previous</span>
                  )}
                  <span className="px-2 text-sm text-slate-500">Page {page} of {pages}</span>
                  {page < pages ? (
                    <Link href={href(page + 1)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Next</Link>
                  ) : (
                    <span aria-disabled="true" className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-300">Next</span>
                  )}
                </div>
              </nav>
            </>
          )}
        </section>
      )}
    </div>
  );
}
