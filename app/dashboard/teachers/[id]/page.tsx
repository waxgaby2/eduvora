import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { formatDate } from "@/app/lib/format";
import { Card, Chips, Detail } from "@/app/components/portal/ui";
import { Avatar, StatusBadge, cap, fmtDate } from "@/app/components/dashboard/student/student-ui";
import { TeacherActions } from "@/app/components/dashboard/teacher/teacher-actions";

export const metadata = { title: "Teacher profile" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (value: any) => (Array.isArray(value) ? value[0] : value);

export default async function TeacherProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Filtering by the verified school means another school's teacher simply is not found
  const supabase = await createClient();
  const [teacher, assigned] = await Promise.all([
    supabase
      .from("teachers")
      .select("id, full_name, email, phone, gender, dob, address, qualification, employment_date, status, created_at")
      .eq("id", id)
      .eq("school_id", school.id)
      .maybeSingle(),
    supabase.from("teacher_assignments").select("classes(class_name), subjects(subject_name)").eq("teacher_id", id).eq("school_id", school.id),
  ]);
  if (teacher.error || assigned.error) throw new Error("Could not load this teacher.");
  if (!teacher.data) notFound();

  const t = teacher.data;
  const byClass = new Map<string, string[]>();
  for (const row of (assigned.data ?? []) as any[]) {
    const className = one(row.classes)?.class_name as string | undefined;
    const subjectName = one(row.subjects)?.subject_name as string | undefined;
    if (className && subjectName) byClass.set(className, [...(byClass.get(className) ?? []), subjectName]);
  }
  const assignments = [...byClass.entries()]
    .map(([className, subjects]) => ({ className, subjects: subjects.sort() }))
    .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/dashboard/teachers" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} aria-hidden /> All teachers
      </Link>

      <section className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:space-y-5 sm:p-7">
        <div className="flex items-center gap-3 sm:gap-4">
          <Avatar name={t.full_name} size={56} />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-slate-900 sm:text-2xl">{t.full_name || "Unnamed teacher"}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500 sm:gap-3">
              <span className="truncate">{t.email}</span>
              <StatusBadge status={t.status} />
            </div>
          </div>
        </div>
        <TeacherActions
          assignments={assignments}
          teacher={{
            id: t.id,
            schoolId: school.id,
            fullName: t.full_name ?? "",
            phone: t.phone ?? "",
            gender: t.gender ?? "",
            employmentDate: t.employment_date ?? "",
            dob: t.dob ?? "",
            address: t.address ?? "",
            qualification: t.qualification ?? "",
            status: t.status,
          }}
        />
      </section>

      {t.status === "inactive" && (
        <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          This teacher is inactive and cannot log in. Their records and assignments are kept.
        </p>
      )}

      <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
        <Card title="Personal information">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Full name" value={t.full_name} />
            <Detail label="Gender" value={t.gender ? cap(t.gender) : null} />
            <Detail label="Date of birth" value={formatDate(t.dob)} />
            <div className="sm:col-span-2">
              <Detail label="Residential address" value={t.address} />
            </div>
          </dl>
        </Card>

        <Card title="Contact information">
          <dl className="grid gap-4">
            <Detail label="Email" value={t.email} />
            <Detail label="Phone number" value={t.phone} />
          </dl>
        </Card>

        <div className="md:col-span-2">
          <Card title="Employment information">
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail label="Employment date" value={formatDate(t.employment_date)} />
              <Detail label="Qualification" value={t.qualification} />
              <Detail label="Added to Ekomee" value={fmtDate(t.created_at)} />
            </dl>
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card title="Classes and subjects">
            {assignments.length === 0 ? (
              <p className="text-sm text-slate-500">No classes assigned yet. Use Manage classes to add some.</p>
            ) : (
              <ul className="space-y-2 sm:space-y-3">
                {assignments.map((a) => (
                  <li key={a.className} className="rounded-xl border border-slate-200 p-3 sm:rounded-2xl sm:p-4">
                    <p className="mb-2 font-semibold text-slate-900 sm:mb-3">{a.className}</p>
                    <Chips items={a.subjects} empty="No subjects." />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
