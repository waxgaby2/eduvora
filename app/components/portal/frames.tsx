import type { ReactNode } from "react";
import { createClient } from "@/app/lib/supabase/server";
import { getBrand, requirePortal } from "@/app/lib/db/role";
import { PortalShell, type NavItem } from "./shell";

// Items without a link are not built yet
export const TEACHER_NAV: NavItem[] = [
  { name: "Dashboard", href: "/teacher" },
  { name: "My Classes", href: "/teacher/classes" },
  { name: "My Subjects", href: "/teacher/subjects" },
  { name: "Students", href: "/teacher/students" },
  { name: "Attendance", href: "/teacher/attendance" },
  { name: "Assessments" },
  { name: "Results" },
  { name: "Timetable" },
  { name: "Profile", href: "/teacher/profile" },
  { name: "Settings", href: "/teacher/settings" },
];

export const STUDENT_NAV: NavItem[] = [
  { name: "Dashboard", href: "/student" },
  { name: "Attendance", href: "/student/attendance" },
  { name: "Settings", href: "/student/settings" },
];

async function Frame({ kind, allowForced, children }: { kind: "teacher" | "student"; allowForced?: boolean; children: ReactNode }) {
  const { user } = await requirePortal(kind, { allowForced });
  const supabase = await createClient();
  const [brand, profile] = await Promise.all([
    getBrand(),
    supabase.from(kind === "teacher" ? "teachers" : "students").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  return (
    <PortalShell
      nav={kind === "teacher" ? TEACHER_NAV : STUDENT_NAV}
      schoolName={brand?.school_name ?? "Your school"}
      userName={profile.data?.full_name ?? (kind === "teacher" ? "Teacher" : "Student")}
    >
      {children}
    </PortalShell>
  );
}

// allowForced lets the Settings page open while a temporary password is still in use
export const TeacherFrame = (props: { allowForced?: boolean; children: ReactNode }) => <Frame kind="teacher" {...props} />;
export const StudentFrame = (props: { allowForced?: boolean; children: ReactNode }) => <Frame kind="student" {...props} />;
