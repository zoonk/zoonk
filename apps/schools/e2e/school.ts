import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { type SeededSchool } from "../../../packages/core/src/schools/seed/write-school";
import { runInCore } from "./run-in-core";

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
