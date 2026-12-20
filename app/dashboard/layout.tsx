import Sidebar from "../components/dashboard/sidebar";
import { redirect } from "next/navigation";
import { createClient } from "../lib/supabase/server";
import { getRole, homeFor } from "../lib/db/role";
import { portalMetadata } from "../lib/metadata";
import { logoUrl } from "../lib/branding";
import { BrandTheme } from "../components/branding/theme";
import Header from "../components/dashboard/header";

export const generateMetadata = () => portalMetadata("Dashboard");

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, role } = await getRole();
  if (!user) redirect("/login");
  // Teachers and students have their own pages
  if (role !== "school") redirect(homeFor(role));

  const supabase = await createClient();
  const { data: school, error } = await supabase
    .from("schools")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw new Error("Could not load your school.");
  if (!school) redirect("/no-access");
  if (!school.setup_completed) redirect("/setup-account/branding");

  const logo = logoUrl(school.logo_path);

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900">
      <BrandTheme color={school.brand_color} />
      <div className="flex min-h-screen">
        <Sidebar schoolName={school.school_name} schoolCode={school.school_code} logoUrl={logo} />
        <div className="min-w-0 flex-1">
          <Header schoolName={school.school_name} schoolCode={school.school_code} logoUrl={logo} />
          <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
