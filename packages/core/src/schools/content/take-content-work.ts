import "server-only";
import { hasQuietRuns } from "../../library/official-units/writing-rows";
import { hasDueSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { type TakenContent, claimOwedContent } from "./claim-owed-content";
import { QUESTION_KINDS } from "./question-work";

const KINDS = [
  ...QUESTION_KINDS,
  "writeItem",
  "writeCourse",
  "writeLanguageLesson",
  "writeOwnLesson",
] as const;

const MOST_TAKEN = 200;

export async function hasContentToWrite(now: Date): Promise<boolean> {
  const waiting = await Promise.all([
    ...KINDS.map((kind) => hasDueSchoolWork({ kind, now })),
    hasQuietRuns(now),
  ]);

  return waiting.includes(true);
}

/** Reads what schools are owed now and claims what nobody has of it. */
export async function takeContentWork(now: Date): Promise<TakenContent> {
  const taken = await Promise.all(
    KINDS.map((kind) => takeDueSchoolWork({ kind, limit: MOST_TAKEN, now })),
  );

  return claimOwedContent({ now, owed: taken.flat() });
}
