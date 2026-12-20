"use client";

import Menubar from "./menubar";
import { SchoolMark } from "./schoolmark";

type SchoolProps = {
  schoolName: string;
  schoolCode: string;
  logoUrl?: string | null;
};

export default function Header({ schoolName, schoolCode, logoUrl }: SchoolProps) {
  return (
    <header className="sticky top-0 z-30 flex min-h-20 items-center justify-between border-b border-slate-200 bg-white lg:px-8 px-3">
      <div className="flex flex-row items-center gap-3 min-w-0">
        <Menubar schoolName={schoolName} schoolCode={schoolCode} logoUrl={logoUrl} />
        <SchoolMark name={schoolName} logo={logoUrl} size={40} />
        <h2 className="truncate font-bold text-black lg:text-2xl">{schoolName}</h2>
      </div>


    </header>
  );
}
