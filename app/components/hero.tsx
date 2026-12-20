import Link from "next/link";
import { BookOpen, GraduationCap, School } from "lucide-react";

const stats = [
  { label: "Active Students", value: "12,540", card: "bg-[#0D9488]/10", text: "text-[#0D9488]" },
  { label: "Assessments Completed", value: "48,320", card: "bg-[#ca5597]/15", text: "text-[#a23f76]" },
  { label: "Institutions", value: "120+", card: "bg-[#5ad624]/15", text: "text-[#357f15]" },
  { label: "Average Performance", value: "87%", card: "bg-[#cdba4d]/20", text: "text-[#7d7023]" },
];

const features = [
  { icon: School, title: "Guided school setup", body: "Choose your school type and create your classes in a few steps." },
  { icon: BookOpen, title: "Subjects per class", body: "Organise the subjects taught in each class." },
  { icon: GraduationCap, title: "Student records", body: "Add students with their class and parent contact details." },
];

export default function Hero() {
  return (
    <>
      <section className="bg-gradient-to-b from-[#0D9488]/5 to-[#F8FAFC] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <div className="text-center lg:text-left">
            <p className="mb-6 inline-block rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0D9488]">
              Modern Academic Management Platform
            </p>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-[#1E293B] sm:text-5xl">
              Streamline Learning, Assessments &amp; <span className="text-[#0D9488]">Academic Workflow</span>
            </h1>
            <p className="mx-auto mt-6 max-w-lg text-base leading-8 text-[#64748B] sm:text-lg lg:mx-0">
              Ekomee helps schools and training institutions manage assessments, monitor performance, and simplify academic operations from one modern platform.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:justify-center lg:justify-start">
              <Link href="/register" className="rounded-2xl bg-[#0D9488] px-7 py-4 text-sm font-semibold text-white shadow-lg shadow-[#0D9488]/20 transition hover:bg-[#134E4A] active:scale-95">
                Get Started
              </Link>
              <a href="#features" className="rounded-2xl border border-[#E2E8F0] bg-white px-7 py-4 text-sm font-semibold text-[#1E293B] transition hover:border-[#0D9488] hover:text-[#0D9488]">
                See Features
              </a>
            </div>
          </div>

          <div className="mx-auto w-full max-w-xl rounded-[28px] border border-[#E2E8F0] bg-white p-4 shadow-2xl shadow-[#0D9488]/10 sm:p-6">
            <div className="grid grid-cols-2 gap-3 sm:gap-5">
              {stats.map((stat) => (
                <div key={stat.label} className={`rounded-2xl p-4 sm:p-5 ${stat.card}`}>
                  <p className="text-sm font-medium text-black/70">{stat.label}</p>
                  <p className={`mt-2 text-2xl font-bold sm:text-3xl ${stat.text}`}>{stat.value}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-[#64748B]">Sample data for illustration</p>
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-20 bg-white px-4 py-16 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-center text-3xl font-bold tracking-tight text-[#1E293B]">Set up your school with ease</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 transition hover:-translate-y-1 hover:shadow-lg">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D9488]/10 text-[#0D9488]">
                  <Icon size={22} aria-hidden />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#1E293B]">{title}</h3>
                <p className="mt-2 text-[#64748B]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
