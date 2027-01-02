import { createHash } from "node:crypto";

export type SeededName = readonly [given: string, family: string];

export type SeededClass = {
  grade: string;
  /** When its subjects meet, for one with days behind it. Any other gets its hours with what it was taught. */
  hours?: Readonly<Record<string, readonly { day: number; ends: string; starts: string }[]>>;
  name: string;
  /** What it has besides a board. */
  room?: readonly ("phone" | "projector" | "tablets")[];
  students: readonly SeededName[];
  subjects: readonly string[];
};

/** Where a UUID puts its dashes, and the version and variant our database's ids carry. */
const UUID_PARTS = [
  { from: 0, prefix: "", to: 8 },
  { from: 8, prefix: "", to: 12 },
  { from: 12, prefix: "7", to: 15 },
  { from: 15, prefix: "8", to: 18 },
  { from: 18, prefix: "", to: 30 },
] as const;

/** The same id for the same words, in the shape the database gives one. */
export function seededId(...parts: readonly string[]): string {
  const hex = createHash("sha256").update(parts.join("\n")).digest("hex");
  return UUID_PARTS.map(({ from, prefix, to }) => `${prefix}${hex.slice(from, to)}`).join("-");
}

export function seededPersonId(key: string, name: SeededName): string {
  return seededId(key, "person", ...name);
}

export function seededClassId(key: string, name: string): string {
  return seededId(key, "class", name);
}

export function seededEnrollmentId(key: string, name: SeededName): string {
  return seededId(key, "enrollment", ...name);
}

export function seededSubjectId(key: string, { name, subject }: { name: string; subject: string }) {
  return seededId(key, "subject", name, subject);
}
