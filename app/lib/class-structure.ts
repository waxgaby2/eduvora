export const SECTIONS = [
  { value: "nursery", label: "Nursery" },
  { value: "primary", label: "Primary" },
  { value: "junior_secondary", label: "Junior Secondary" },
  { value: "senior_secondary", label: "Senior Secondary" },
  { value: "other", label: "Other" },
] as const;

export const sectionLabel = (value?: string | null) => SECTIONS.find((s) => s.value === value)?.label ?? "Other";

// The name a classroom gets by default: JSS 1A, Primary 1 Blue, SS 1 Science A
export function roomName(level: string, stream?: string | null, arm?: string | null) {
  const base = stream ? `${level} ${stream}` : level;
  if (!arm) return base;
  return !stream && /^[A-Za-z0-9]$/.test(arm) ? `${base}${arm}` : `${base} ${arm}`;
}
