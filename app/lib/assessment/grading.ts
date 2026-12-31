// Shared assessment and grading rules. The database enforces the same rules
// (save_assessment_config / save_grading_config); this module gives instant feedback in the form.

export const ASSESSMENT_CODES = ["first_test", "second_test", "examination"] as const;
export type AssessmentCode = (typeof ASSESSMENT_CODES)[number];

export type AssessmentComponentInput = { code: AssessmentCode; max_score: number };

export type GradingLevelInput = {
  min_score: number;
  max_score: number;
  grade: string;
  remark: string;
};

export const ASSESSMENT_LABELS: Record<AssessmentCode, string> = {
  first_test: "First Test",
  second_test: "Second Test",
  examination: "Examination",
};

export const DEFAULT_ASSESSMENT_COMPONENTS: AssessmentComponentInput[] = [
  { code: "first_test", max_score: 20 },
  { code: "second_test", max_score: 20 },
  { code: "examination", max_score: 60 },
];

export const DEFAULT_GRADING_LEVELS: GradingLevelInput[] = [
  { min_score: 70, max_score: 100, grade: "A", remark: "Excellent" },
  { min_score: 60, max_score: 69, grade: "B", remark: "Very Good" },
  { min_score: 50, max_score: 59, grade: "C", remark: "Good" },
  { min_score: 45, max_score: 49, grade: "D", remark: "Fair" },
  { min_score: 40, max_score: 44, grade: "E", remark: "Pass" },
  { min_score: 0, max_score: 39, grade: "F", remark: "Fail" },
];

export const ASSESSMENT_TOTAL = 100;

export function assessmentTotal(components: AssessmentComponentInput[]): number {
  return components.reduce((sum, c) => sum + (Number.isFinite(c.max_score) ? c.max_score : 0), 0);
}

/** Returns a message for the first problem found, or null when the structure is valid. */
export function validateAssessment(components: AssessmentComponentInput[]): string | null {
  if (components.length !== ASSESSMENT_CODES.length) {
    return "Exactly three assessment components are required.";
  }
  const seen = new Set<string>();
  for (const component of components) {
    if (!(ASSESSMENT_CODES as readonly string[]).includes(component.code)) {
      return "Unknown assessment component.";
    }
    if (seen.has(component.code)) return "Each assessment component can only appear once.";
    seen.add(component.code);
    if (!Number.isInteger(component.max_score) || component.max_score < 1 || component.max_score > 100) {
      return `${ASSESSMENT_LABELS[component.code]} must be a whole number from 1 to 100.`;
    }
  }
  const total = assessmentTotal(components);
  if (total !== ASSESSMENT_TOTAL) {
    return `The maximum scores must add up to ${ASSESSMENT_TOTAL} (currently ${total}).`;
  }
  return null;
}

/** Returns a message for the first problem found, or null when the grading structure is valid. */
export function validateGrading(levels: GradingLevelInput[]): string | null {
  if (levels.length === 0) return "Add at least one grading level.";

  for (const level of levels) {
    if (!Number.isInteger(level.min_score) || !Number.isInteger(level.max_score)) {
      return "Minimum and maximum scores must be whole numbers.";
    }
    if (level.min_score < 0 || level.max_score > 100) return "Scores must be between 0 and 100.";
    if (level.min_score > level.max_score) {
      return `The minimum score cannot exceed the maximum score${level.grade.trim() ? ` (grade ${level.grade.trim()})` : ""}.`;
    }
    if (!level.grade.trim()) return "Grade labels cannot be empty.";
    if (!level.remark.trim()) return "Grade remarks cannot be empty.";
  }

  const sorted = [...levels].sort((a, b) => a.min_score - b.min_score || a.max_score - b.max_score);

  const grades = new Set<string>();
  for (const level of sorted) {
    const grade = level.grade.trim();
    if (grades.has(grade)) return `Grade ${grade} is used more than once.`;
    grades.add(grade);
  }

  let previousMax: number | null = null;
  for (const level of sorted) {
    if (previousMax === null) {
      if (level.min_score !== 0) return `Scores 0 to ${level.min_score - 1} have no grade.`;
    } else if (level.min_score <= previousMax) {
      return `Grading ranges overlap at score ${level.min_score}.`;
    } else if (level.min_score > previousMax + 1) {
      return `Scores ${previousMax + 1} to ${level.min_score - 1} have no grade.`;
    }
    previousMax = level.max_score;
  }

  if (previousMax !== 100) return `Grading must end at score 100 (currently ${previousMax}).`;
  return null;
}
