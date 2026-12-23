export const SECTIONS = [
  { value: "nursery", label: "Nursery" },
  { value: "primary", label: "Primary" },
  { value: "junior_secondary", label: "Junior Secondary" },
  { value: "senior_secondary", label: "Senior Secondary" },
  { value: "other", label: "Other" },
] as const;

export const sectionLabel = (value?: string | null) => SECTIONS.find((s) => s.value === value)?.label ?? "Other";

// Only senior secondary classes can have departments (Science, Arts, Commercial or your own)
export const isSenior = (section?: string | null) => section === "senior_secondary";

// How a classroom is written: JSS1 + A = JSS1A, Primary 1 + Blue = Primary 1 Blue
export function roomLabel(className: string, arm?: string | null) {
  if (!arm) return className;
  return /[0-9]$/.test(className) && /^[A-Za-z0-9]$/.test(arm) ? `${className}${arm}` : `${className} ${arm}`;
}

// Messages the database raises when a student is placed in a class, arm or department that does not fit
const PLACEMENT_ERRORS = [
  "That class does not exist in this school",
  "That class is not active",
  "That arm is not available for this class",
  "Choose an arm for this class",
  "Departments are only for senior secondary classes",
  "That department is not available for this class",
];

export const placementMessage = (message?: string | null) =>
  PLACEMENT_ERRORS.find((known) => message?.includes(known)) ?? null;
