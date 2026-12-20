import type { Metadata } from "next";
import { getBrand } from "@/app/lib/db/role";
import { logoUrl } from "@/app/lib/branding";

// Pages set `export const metadata = { title: "Students" }` and get "Students | School name".
// Pages with no title show "<defaultTitle> | School name".
// The tab icon is the school's logo. The logo's file name changes on every upload,
// so browsers never keep showing an old one; no logo keeps the Ekomee icon.
export async function portalMetadata(defaultTitle = "Dashboard"): Promise<Metadata> {
  const brand = await getBrand();
  const schoolName = brand?.school_name ?? "Ekomee";
  const icon = logoUrl(brand?.logo_path);

  return {
    title: {
      default: `${defaultTitle} | ${schoolName}`,
      template: `%s | ${schoolName}`,
    },
    ...(icon ? { icons: { icon: [{ url: icon, type: "image/webp" }] } } : {}),
  };
}
