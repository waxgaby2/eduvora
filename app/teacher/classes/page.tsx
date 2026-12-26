import Link from "next/link";
import { createClient } from "@/app/lib/supabase/server";
import { requirePortal } from "@/app/lib/db/role";
import { TeacherFrame } from "@/app/components/portal/frames";
import { Card, Chips } from "@/app/components/portal/ui";

export const metadata = { title: "My Classes" };

type Teaching = { class_id: string; arm_id: string | null; class_name: string; subjects: string[] };
type Looked = { class_id: string; arm_id: string | null; class_name: string; student_count: number };

const href = (classId: string, armId: string | null) => `/teacher/classes/${classId}${armId ? `?arm=${armId}` : ""}`;

export default async function TeacherClasses() {
  await requirePortal("teacher");
  const supabase = await createClient();
  const [teaching, mine] = await Promise.all([supabase.rpc("my_teaching"), supabase.rpc("my_class_teacher_classes")]);
  if (teaching.error || mine.error) throw new Error("Could not load your classes.");

  const subjectClasses = (teaching.data ?? []) as Teaching[];
  const classTeacherOf = (mine.data ?? []) as Looked[];

  return (
    <TeacherFrame>
      <h1 className="text-2xl font-bold">My Classes</h1>

      {classTeacherOf.length === 0 && subjectClasses.length === 0 ? (
        <Card title="No classes yet">
          <p className="text-sm text-slate-500">Your school has not assigned you to a class yet.</p>
        </Card>
      ) : (
        <>
          {classTeacherOf.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Classes you look after</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {classTeacherOf.map((item) => (
                  <Link key={`${item.class_id}:${item.arm_id}`} href={href(item.class_id, item.arm_id)} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md sm:p-5">
                    <p className="font-semibold text-slate-900">{item.class_name}</p>
                    <p className="mt-1 text-sm text-slate-500">{`Class teacher \u00b7 ${item.student_count} active students`}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {subjectClasses.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Subjects you teach</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {subjectClasses.map((item) => (
                  <Link key={`${item.class_id}:${item.arm_id}`} href={href(item.class_id, item.arm_id)} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md sm:p-5">
                    <p className="mb-3 font-semibold text-slate-900">{item.class_name}</p>
                    <Chips items={item.subjects} empty="No subjects assigned." />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </TeacherFrame>
  );
}
