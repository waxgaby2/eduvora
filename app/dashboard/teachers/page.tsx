import Link from "next/link";
import { redirect } from "next/navigation";
import { UserCheck, UserX, Users } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { Avatar, StatusBadge } from "@/app/components/dashboard/student/student-ui";
import { StatCard } from "@/app/components/dashboard/stat-card";
import { TeacherFilters } from "@/app/components/dashboard/teacher/teachers-filters";
import { AddTeacherButton } from "@/app/components/dashboard/teacher/add-teacher-button";

export const metadata = { title: "Teachers" };

const PAGE_SIZE = 10;

type Search = { q?: string; class?: string; status?: string; page?: string };

export default async function TeachersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Everything from the address bar is cleaned before use
  const q = (sp.q ?? "")
    .replace(/[^A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF '.@_\-]/g, "")
    .trim()
    .slice(0, 60);
  const status = sp.status === "active" || sp.status === "inactive" ? sp.status : "";
  const className = (sp.class ?? "").slice(0, 80);
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  const count = () =>
    supabase.from("teachers").select("id", { count: "exact", head: true }).eq("school_id", school.id);

  // Teachers of the chosen class are found first, so the list still shows all of their classes
  let classTeacherIds: string[] | null = null;
  if (className) {
    const { data, error } = await supabase
      .from("teacher_assignments")
      .select("teacher_id, classes!inner(class_name)")
      .eq("school_id", school.id)
      .eq("classes.class_name", className);
    if (error) throw new Error("Could not load teachers.");
    classTeacherIds = [...new Set((data ?? []).map((row) => row.teacher_id as string))];
  }

  let list = supabase
    .from("teachers")
    .select("id, full_name, email, phone, status, teacher_assignments(classes(class_name))", { count: "exact" })
    .eq("school_id", school.id);
  if (q) list = list.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`);
  if (status) list = list.eq("status", status);
  if (classTeacherIds) list = list.in("id", classTeacherIds.length ? classTeacherIds : ["00000000-0000-0000-0000-000000000000"]);
  list = list.order("created_at", { ascending: false }).order("id").range(from, from + PAGE_SIZE - 1);

  const [total, active, inactive, classRows, rows] = await Promise.all([
    count(),
    count().eq("status", "active"),
    count().eq("status", "inactive"),
    supabase.from("classes").select("class_name").eq("school_id", school.id),
    list,
  ]);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (className) params.set("class", className);
  if (status) params.set("status", status);
  const href = (target: number) => {
    const next = new URLSearchParams(params);
    if (target > 1) next.set("page", String(target));
    return `/dashboard/teachers${next.toString() ? `?${next}` : ""}`;
  };

  if (rows.error?.code === "PGRST103" && page > 1) redirect(href(1));
  if (total.error || active.error || inactive.error || classRows.error || rows.error) {
    throw new Error("Could not load teachers.");
  }

  const teachers = rows.data ?? [];
  const matches = rows.count ?? 0;
  const pages = Math.max(1, Math.ceil(matches / PAGE_SIZE));
  const classes = (classRows.data ?? [])
    .map((c) => c.class_name as string)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const classNames = (t: any): string[] =>
    [
      ...new Set<string>(
        (t.teacher_assignments ?? [])
          .map((row: any) => (Array.isArray(row.classes) ? row.classes[0]?.class_name : row.classes?.class_name))
          .filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Teachers</h1>
          <p className="mt-1 text-sm text-slate-500 sm:text-base">Manage your teaching staff and what they teach.</p>
        </div>
        <AddTeacherButton schoolId={school.id} />
      </div>

      <section className="grid grid-cols-3 gap-2 sm:gap-6">
        <StatCard title="Total teachers" shortTitle="Total" value={total.count ?? 0} icon={Users} />
        <StatCard title="Active teachers" shortTitle="Active" value={active.count ?? 0} icon={UserCheck} />
        <StatCard title="Inactive teachers" shortTitle="Inactive" value={inactive.count ?? 0} icon={UserX} />
      </section>

      {(total.count ?? 0) === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center sm:rounded-3xl sm:py-14">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft,#eef2ff)]">
            <Users size={24} className="text-[var(--brand,#4338ca)]" aria-hidden />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-slate-900">No teachers yet</h2>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Add your first teacher and assign the classes and subjects they teach.</p>
        </div>
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
          <TeacherFilters classes={classes} initial={{ q, class: className, status }} />

          {teachers.length === 0 ? (
            <div className="py-10 text-center">
              <h2 className="font-semibold text-slate-900">No teachers match your search</h2>
              <p className="mt-1 text-sm text-slate-500">Try a different name, email or filter.</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th scope="col" className="py-3 pr-4 font-medium">Teacher</th>
                      <th scope="col" className="px-4 py-3 font-medium">Phone</th>
                      <th scope="col" className="px-4 py-3 font-medium">Classes</th>
                      <th scope="col" className="px-4 py-3 font-medium">Status</th>
                      <th scope="col" className="py-3 pl-4 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teachers.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/60">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <Avatar name={t.full_name} />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900">{t.full_name || "Unnamed"}</p>
                              <p className="truncate text-xs text-slate-500">{t.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{t.phone || "\u2014"}</td>
                        <td className="px-4 py-3 text-slate-600">{classNames(t).join(", ") || "None yet"}</td>
                        <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                        <td className="py-3 pl-4 text-right">
                          <Link href={`/dashboard/teachers/${t.id}`} className="font-medium text-[var(--brand,#4338ca)] hover:underline">View</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-2 md:hidden">
                {teachers.map((t) => (
                  <li key={t.id}>
                    <Link href={`/dashboard/teachers/${t.id}`} className="block rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={t.full_name} size={36} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">{t.full_name || "Unnamed"}</p>
                            <p className="truncate text-xs text-slate-500">{t.email}</p>
                          </div>
                        </div>
                        <StatusBadge status={t.status} />
                      </div>
                      <p className="mt-2 truncate text-xs text-slate-500">
                        {`${t.phone || "No phone"} \u00b7 ${classNames(t).join(", ") || "No classes yet"}`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>

              <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row">
                <p className="text-sm text-slate-500">{`Showing ${from + 1}\u2013${from + teachers.length} of ${matches}`}</p>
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
