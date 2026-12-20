export default function Footer() {
  return (
    <footer className="border-t border-[#E2E8F0] bg-white px-4 py-10 sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 text-center sm:flex-row sm:text-left">
        <div>
          <h2 className="text-xl font-bold text-[#134E4A]">Ekomee</h2>
          <p className="mt-2 text-sm text-[#64748B]">
            Modern academic management platform for schools and institutions.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm text-[#64748B]">
          <a href="#" className="transition-colors duration-300 hover:text-[#0D9488]">
            Features
          </a>
          <a href="#" className="transition-colors duration-300 hover:text-[#0D9488]">
            Pricing
          </a>
          <a href="#" className="transition-colors duration-300 hover:text-[#0D9488]">
            Contact
          </a>
        </div>
      </div>
    </footer>
  );
}
