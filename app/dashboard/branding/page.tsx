import { redirect } from "next/navigation";
import { getSchool } from "@/app/lib/db/schooldata";
import { logoUrl } from "@/app/lib/branding";
import { BrandingForm } from "@/app/components/branding/branding-form";

export const metadata = { title: "Branding" };

export default async function BrandingPage() {
  const school = await getSchool();
  if (!school) redirect("/no-access");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Branding</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 sm:text-base">Your logo and colour appear across your school&apos;s pages.</p>
      </div>
      <BrandingForm
        mode="settings"
        schoolId={school.id}
        schoolName={school.school_name}
        initialColor={school.brand_color}
        initialLogoUrl={logoUrl(school.logo_path)}
      />
    </div>
  );
}
