"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "../lib/client";
import { createClasses } from "../actions/schoolSetup/addClasses";

// The usual Nigerian structure, offered as a starting point only. Arms and streams come later under Classes.
const SCHOOL_CLASSES: Record<string, string[]> = {
  Nursery: ["Nursery 1", "Nursery 2"],
  Primary: ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"],
  Secondary: ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3"],
};
const STANDARD = Object.values(SCHOOL_CLASSES).flat();

const toggle = (list: string[], item: string) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

function Option({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        selected
          ? "border-indigo-700 bg-indigo-50 text-indigo-700"
          : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50"
      }`}
    >
      {label}
      {selected && <Check size={16} aria-hidden />}
    </button>
  );
}

export default function SetupAcc() {
  const [schoolTypes, setSchoolTypes] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [customClass, setCustomClass] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const available = schoolTypes.flatMap((type) => SCHOOL_CLASSES[type]);
  const custom = selected.filter((name) => !STANDARD.includes(name));

  // Finished schools leave this page. Login and ownership are checked in layout.tsx
  useEffect(() => {
    async function checkSetup() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from("schools")
        .select("setup_completed")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (data?.setup_completed) router.replace("/dashboard");
    }
    checkSetup().catch(() => toast.error("Could not check your setup. Please refresh."));
  }, [router]);

  function addCustomClass() {
    const value = customClass.trim();
    if (!value) return;
    if (!selected.some((name) => name.toLowerCase() === value.toLowerCase())) {
      setSelected((prev) => [...prev, value]);
    }
    setCustomClass("");
  }

  async function handleSubmit() {
    if (loading) return;
    setLoading(true);
    try {
      const result = await createClasses({ className: selected });
      if (!result.success) {
        toast.error(result.error ?? "Could not save your classes.");
        return;
      }
      router.push("/setup-account/subjects");
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-indigo-50 px-4 py-10 sm:py-12">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="space-y-2 text-center">
          <p className="text-sm font-medium text-indigo-700">Step 1 of 2</p>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Set Up Your School</h1>
          <p className="text-slate-600">Choose the class levels your school has. You can add arms, streams or more levels later under Classes.</p>
        </div>

        <fieldset disabled={loading} className="min-w-0 space-y-6">
          <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold text-slate-900">School type</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {Object.keys(SCHOOL_CLASSES).map((type) => (
                <Option key={type} label={type} selected={schoolTypes.includes(type)} onClick={() => setSchoolTypes((prev) => toggle(prev, type))} />
              ))}
            </div>
          </section>

          <section className="space-y-5 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">Class levels</h2>
              <span className="text-sm text-slate-500">{selected.length} selected</span>
            </div>

            {available.length === 0 && (
              <p className="text-sm text-slate-500">Pick a school type above, or add your own levels below.</p>
            )}

            {available.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {available.map((name) => (
                  <Option key={name} label={name} selected={selected.includes(name)} onClick={() => setSelected((prev) => toggle(prev, name))} />
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                aria-label="Custom class name"
                value={customClass}
                onChange={(e) => setCustomClass(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomClass();
                  }
                }}
                placeholder="Add your own level"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-700 focus:ring-2 focus:ring-indigo-200"
              />
              <button type="button" onClick={addCustomClass} className="cursor-pointer rounded-xl bg-indigo-700 px-5 text-sm font-medium text-white hover:bg-indigo-800">
                Add
              </button>
            </div>

            {custom.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {custom.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Remove ${item}`}
                    onClick={() => setSelected((prev) => toggle(prev, item))}
                    className="cursor-pointer rounded-full bg-indigo-100 px-3 py-1 text-sm text-indigo-700 hover:bg-indigo-200"
                  >
                    {item} \u00d7
                  </button>
                ))}
              </div>
            )}
          </section>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || selected.length < 1}
            className="w-full cursor-pointer rounded-xl bg-indigo-700 py-3.5 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Saving..." : "Continue"}
          </button>
        </fieldset>
      </div>
    </div>
  );
}
