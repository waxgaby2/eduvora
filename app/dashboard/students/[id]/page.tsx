import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/app/lib/supabase/server";
import { getSchool } from "@/app/lib/db/schooldata";
import { formatDate } from "@/app/lib/format";
import { Card, Detail } from "@/app/components/portal/ui";
import { Avatar, StatusBadge, cap, fmtDate } from "@/app/components/dashboard/student/student-ui";
import { StudentActions } from "@/app/components/dashboard/student/student-actions";
import { ResetPasswordButton } from "@/app/components/dashboard/reset-password-dialog";

export const metadata = { title: "Student profile" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StudentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const school = await getSchool();
  if (!school) redirect("/no-access");

  // Filtering by the verified school means another school's student simply is not found
  const supabase = await createClient();
  const [student, classRows] = await Promise.all([
    supabase
      .from("students")
      .select("id, full_name, student_id, class_name, gender, dob, email, address, parent_name, parent_number, status, created_at")
      .eq("id", id)
      .eq("school_id", school.id)
      .maybeSingle(),
    supabase.from("classes").select("class_name").eq("school_id", school.id),
  ]);
  if (student.error || classRows.error) throw new Error("Could not load this student.");
  if (!student.data) notFound();

  const s = student.data;
  const classes = (classRows.data ?? [])
    .map((c) => c.class_name as string)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/dashboard/students" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} aria-hidden /> All students
      </Link>

      <section className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-center gap-4">
          <Avatar name={s.full_name} size={64} />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold text-slate-900">{s.full_name || "Unnamed student"}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500">
              <span className="font-mono">{s.student_id}</span>
              <StatusBadge status={s.status} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <StudentActions
            classes={classes}
            student={{
              id: s.id,
              fullName: s.full_name ?? "",
              dob: s.dob ?? "",
              gender: s.gender ?? "",
              address: s.address ?? "",
              parentName: s.parent_name ?? "",
              parentNumber: s.parent_number ?? "",
              className: s.class_name ?? "",
              status: s.status,
            }}
          />
          <ResetPasswordButton kind="student" id={s.id} name={s.full_name || "this student"} />
        </div>
      </section>

      {s.status === "inactive" && (
        <p role="status" className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          This student is inactive and cannot log in. Their records are kept.
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Personal information">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Full name" value={s.full_name} />
            <Detail label="Date of birth" value={formatDate(s.dob)} />
            <Detail label="Gender" value={s.gender ? cap(s.gender) : null} />
            <Detail label="Student email" value={s.email} />
            <div className="sm:col-span-2">
              <Detail label="Home address" value={s.address} />
            </div>
          </dl>
        </Card>

        <Card title="Parent or guardian">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Name" value={s.parent_name} />
            <Detail label="Phone number" value={s.parent_number} />
          </dl>
        </Card>

        <div className="md:col-span-2">
          <Card title="Academic information">
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail label="Admission number" value={s.student_id} />
              <Detail label="Current class" value={s.class_name} />
              <Detail label="Admission date" value={fmtDate(s.created_at)} />
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
