import "server-only";
import { type Assignment, type Work } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getSchoolDay } from "../access/school-day";
import { toDay } from "../day/day-date";
import { findLatestTry, isWorkDone, readWorkDecision } from "./work-decision";

/** The school's own day for a moment, as a page shows it. */
export function toSchoolDay(date: Date, timeZone: string): string {
  return toDay(getSchoolDay({ now: date, timeZone }));
}

type Tried = Pick<Work, "decision" | "enrollmentId" | "state" | "try"> & {
  _count: { answers: number };
};

export type StudentWorkState = "again" | "done" | "notYet" | "started" | "toCheck";

/** Where one student is with what they were given, from all their tries. */
export function getStudentWorkState(tries: readonly Tried[]): StudentWorkState {
  const latest = findLatestTry(tries);

  if (!latest) {
    return "notYet";
  }

  if (latest.state === "handedIn" || tries.some(({ _count }) => _count.answers > 0)) {
    return "toCheck";
  }

  if (readWorkDecision(latest)?.again) {
    return "again";
  }

  return isWorkDone(tries) ? "done" : "started";
}

/** What a question reads as, from whichever kind of work asked it. */
export function listQuestionTexts({ content }: Pick<Assignment, "content">): Map<string, string> {
  const questions =
    isJsonObject(content) && Array.isArray(content.questions) ? content.questions : [];

  return new Map(
    questions.flatMap((question: unknown) => {
      if (!isJsonObject(question) || typeof question.id !== "string") {
        return [];
      }

      const inside = isJsonObject(question.content) ? question.content : question;
      const text = [inside.question, inside.statement].find((one) => typeof one === "string");
      return text ? [[question.id, text] as const] : [];
    }),
  );
}
