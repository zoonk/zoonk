import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { type SeededSchool } from "../../../packages/core/src/schools/seed/write-school";
import { runInCore } from "./run-in-core";

/** A class of one student, for a test about something else. */
export const SIXTH_GRADE = {
  grade: "6",
  name: "6A",
  students: [["Ava", "Moss"]],
  subjects: ["math"],
} satisfies SeededSchool["classes"][number];

/** One invented school for one test, with the accounts named in it already made. */
export function makeSchool(
  school: Omit<SeededSchool, "confirmed" | "key" | "place" | "timeZone" | "year"> &
    Partial<SeededSchool>,
): Promise<string> {
  return runInCore("write-school.ts", {
    confirmed: true,
    key: uniqueTag(),
    place: "US-OR",
    timeZone: "America/Los_Angeles",
    year: 2026,
    ...school,
  });
}

/** A teacher who starts alone, with no class yet. */
export function makeSpaceAlone({
  email,
  ...school
}: Pick<Partial<SeededSchool>, "place"> & { email: string }): Promise<string> {
  return makeSchool({
    classes: [],
    confirmed: false,
    kind: "solo",
    name: "Teresa’s class",
    staff: [{ email, name: ["Teresa", "Orr"], role: "teacherAlone" }],
    ...school,
  });
}
