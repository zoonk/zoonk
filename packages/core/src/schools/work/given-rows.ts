import "server-only";
import { type Assignment, type Work, and, eq, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { isJsonObject } from "@zoonk/utils/json";
import { getSchoolDay } from "../access/school-day";
import { isTryOver } from "../tests/test-clock";
import { findLatestTry, readWorkDecision } from "./work-decision";

/** The school's own day for a moment, as a page shows it. */
export function toSchoolDay(date: Date, timeZone: string): string {
  return toIsoDay(getSchoolDay({ now: date, timeZone }));
}

/** How many answers of a try wait for a teacher. */
export const WAITING_ANSWERS = {
  waiting: ({ id, schoolId }: Pick<typeof tables.works, "id" | "schoolId">) => {
    const { schoolId: ofSchool, verdict, workId } = tables.workAnswers;
    const isWaiting = and(eq(ofSchool, schoolId), eq(workId, id), eq(verdict, "waiting"));
    return sql<number>`(SELECT count(*)::int FROM ${tables.workAnswers} WHERE ${isWaiting})`;
  },
} as const;

/** What says where a student is with their work, and whose it is. */
export const WORK_STATE_FIELDS = {
  columns: {
    decision: true,
    endsAt: true,
    enrollmentId: true,
    place: true,
    startedAt: true,
    state: true,
    try: true,
  },
  extras: WAITING_ANSWERS,
} as const;

type Tried = Pick<Work, "decision" | "endsAt" | "place" | "startedAt" | "state" | "try"> & {
  waiting: number;
};

export const WORK_STATES = ["again", "done", "notYet", "started", "toCheck"] as const;
type WorkState = (typeof WORK_STATES)[number];

/**
 * Where one student is with what they were given, from all their tries. Every list, count and queue asks it here.
 * A test is over when it was handed in or its time ran out: until then what they wrote is nobody's to read,
 * and only their latest try counts.
 */
export function findWorkState({
  asked: { dueAt, kind },
  now,
  tries,
}: {
  asked: Pick<Assignment, "dueAt" | "kind">;
  now: Date;
  tries: readonly Tried[];
}): WorkState {
  const latest = findLatestTry(tries);

  if (!latest) {
    return "notYet";
  }

  const isOver = isTryOver({ closesAt: dueAt, now, work: latest });

  if (kind === "test") {
    const checked = latest.waiting > 0 ? "toCheck" : "done";
    return isOver ? checked : "started";
  }

  if (latest.state === "handedIn" || tries.some(({ waiting }) => waiting > 0)) {
    return "toCheck";
  }

  if (readWorkDecision(latest)?.again) {
    return "again";
  }

  return isOver ? "done" : "started";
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
