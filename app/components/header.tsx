import Link from "next/link";

const links = [
  { href: "#features", label: "Features" },
  { href: "/login", label: "Login" },
];

export function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-[#E2E8F0] bg-[#F8FAFC]/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3">
        <Link href="/" className="text-2xl font-bold tracking-tight text-[#134E4A]">
          Ekomee
        </Link>

        <nav aria-label="Main" className="flex items-center gap-3 sm:gap-6">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="hidden text-sm font-medium text-[#64748B] hover:text-[#0D9488] sm:block">
              {link.label}
            </a>
          ))}
          <a href="/login" className="text-sm font-medium text-[#64748B] sm:hidden">
            Login
          </a>
          <Link href="/register" className="rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#134E4A] active:scale-95">
            Get Started
          </Link>
        </nav>
      </div>
    </header>
  );
}
