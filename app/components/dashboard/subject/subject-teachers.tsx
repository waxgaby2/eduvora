"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { assignTeacherSubject, unassignTeacherSubject } from "@/app/actions/subjects/manage-subjects";

type Row = { classId: string; className: string; teachers: { id: string; name: string }[] };

// Who teaches this subject in each class that offers it
export function SubjectTeachers({
  subjectId,
  rows,
  available,
}: {
  subjectId: string;
  rows: Row[];
  available: { id: string; name: string }[];
}) {
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function run(action: () => Promise<{ success: boolean; error?: string }>, done: string) {
    if (pending) return;
    setPending(true);
    try {
      const result = await action();
      if (!result.success) return void toast.error(result.error ?? "Something went wrong.");
      toast.success(done);
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">Offer this subject in a class first, then assign its teachers here.</p>;
  }

  return (
    <ul className="space-y-3" aria-busy={pending}>
      {rows.map((row) => {
        const assigned = new Set(row.teachers.map((t) => t.id));
        const options = available.filter((t) => !assigned.has(t.id));
        return (
          <li key={row.classId} className="rounded-2xl border border-slate-200 p-4">
            <p className="font-semibold text-slate-900">{row.className}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {row.teachers.length === 0 && <span className="text-sm text-slate-500">No teacher assigned yet.</span>}
              {row.teachers.map((teacher) => (
                <span key={teacher.id} className="flex items-center gap-2 rounded-full bg-[var(--brand-soft,#eef2ff)] px-3 py-1 text-sm text-[var(--brand,#4338ca)]">
                  {teacher.name}
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={`Remove ${teacher.name} from ${row.className}`}
                    onClick={() => run(() => unassignTeacherSubject({ teacherId: teacher.id, classId: row.classId, subjectId }), "Teacher removed")}
                    className="cursor-pointer hover:text-red-600 disabled:opacity-50"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-3 max-w-xs">
              <Select value="" disabled={pending || options.length === 0} onValueChange={(teacherId) => run(() => assignTeacherSubject({ teacherId, classId: row.classId, subjectId }), "Teacher assigned")}>
                <SelectTrigger className="w-full border-slate-300 bg-white" aria-label={`Assign a teacher to ${row.className}`}>
                  <SelectValue placeholder={options.length === 0 ? "No more active teachers" : "Assign a teacher"} />
                </SelectTrigger>
                <SelectContent>
                  {options.map((teacher) => (
                    <SelectItem key={teacher.id} value={teacher.id}>{teacher.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
