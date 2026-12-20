export const LEVELS = [
  "Nursery 1", "Nursery 2",
  "Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6",
  "JSS1", "JSS2", "JSS3",
  "SS1", "SS2", "SS3",
  "Other",
];

// Streams are optional and free text; these are only suggestions
export const STREAM_SUGGESTIONS = ["Science", "Arts", "Commercial", "A", "B", "C"];

export const buildClassName = (level: string, stream: string) =>
  level === "Other" ? stream.trim() : [level, stream.trim()].filter(Boolean).join(" ");
