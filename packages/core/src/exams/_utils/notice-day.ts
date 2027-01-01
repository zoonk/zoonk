import "server-only";
import { type ExamBlueprint, type Goal, db, jsonAt } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { isJsonObject } from "@zoonk/utils/json";
import { examEditionSchema } from "../../library/exams/blueprint-contract";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { NOTICE_SOURCE } from "../../plans/plan-change-contract";
import { type NoSitting, type NoticeDay } from "../../plans/plan-view-contract";
import { isBookedExam } from "../../view-models/onboarding/onboarding-steps";
import { readOfferedNoticeDay } from "../kept-month";
import { isUnchosenEstimate } from "./exam-calendar";
import { getExamEditionDays } from "./exam-edition-days";
import { countSittingDays } from "./exam-sitting-days";
import {
  type SittingDay,
  findClosestSittings,
  findLearnerSitting,
  findNearestSitting,
  groupSittings,
} from "./exam-sittings";
import { readExamMonth, readExamYear } from "./named-exam-time";

type NoticeDayBlueprint = Pick<ExamBlueprint, "edition" | "ownerId" | "structure">;

export type NoticeDates = {
  day: NoticeDay | null;
  nextSitting: string | null;
  noSitting: NoSitting | null;
};

const NO_NOTICE_DATES: NoticeDates = { day: null, nextSitting: null, noSitting: null };

function getTomorrow(today: string): string {
  return toIsoDate(addDays(fromIsoDate(today), 1));
}

function readNoticeDays({
  blueprint,
  details,
  goalDate,
  today,
}: {
  blueprint: NoticeDayBlueprint;
  details: unknown;
  goalDate: string | null;
  today: string;
}) {
  return getExamEditionDays({
    edition: examEditionSchema.safeParse(blueprint.edition).data ?? null,
    examMonth: readExamMonth(details),
    examYear: readExamYear(details),
    from: today,
    goalDate,
    sittingDays: countSittingDays(blueprint.structure),
  });
}

/** A day the notice set moves to its nearest sitting when that sitting moved out of its month. */
function findMovedSitting<Day extends SittingDay>({
  days,
  goalDate,
  isNoticeDated,
  tomorrow,
}: {
  days: readonly Day[];
  goalDate: string | null;
  isNoticeDated: boolean;
  tomorrow: string;
}): Day[] | null {
  return goalDate && isNoticeDated
    ? findNearestSitting({ date: goalDate, days: days.filter((day) => day.date >= tomorrow) })
    : null;
}

/** The day to look near, or null for whichever sitting comes next. */
function findMeantDate({
  blueprint,
  details,
  goalDate,
  noticeDate,
  today,
}: {
  blueprint: NoticeDayBlueprint;
  details: unknown;
  goalDate: string | null;
  noticeDate: string | null;
  today: string;
}): string | null {
  if (goalDate === null || goalDate < today) {
    return null;
  }

  const isUnchosen =
    goalDate === noticeDate &&
    isUnchosenEstimate({
      details,
      edition: examEditionSchema.safeParse(blueprint.edition).data ?? null,
      goalDate,
      sittingDays: countSittingDays(blueprint.structure),
    });

  return isUnchosen ? null : goalDate;
}

function getNoticeDay({
  blueprint,
  details,
  goalDate,
  kept = [],
  noticeDate,
  today,
}: {
  blueprint: NoticeDayBlueprint | null;
  details: unknown;
  goalDate: string | null;
  kept?: readonly string[];
  noticeDate: string | null;
  today: string;
}): NoticeDay | null {
  if (!blueprint || blueprint.ownerId !== null) {
    return null;
  }

  const meant = findMeantDate({ blueprint, details, goalDate, noticeDate, today });
  const { days, estimated } = readNoticeDays({ blueprint, details, goalDate: meant, today });
  const isNoticeDated = goalDate === noticeDate || goalDate === null || goalDate < today;
  const tomorrow = getTomorrow(today);

  const sitting =
    findLearnerSitting({ days, from: tomorrow, goalDate: meant }) ??
    findMovedSitting({ days, goalDate: meant, isNoticeDated, tomorrow });

  const offered = sitting?.find((day) => day.date >= tomorrow);

  if (!offered || offered.date === goalDate || (estimated && !isNoticeDated)) {
    return null;
  }

  const next = offered.date;

  if (kept.includes(next) || next === readOfferedNoticeDay(details)) {
    return null;
  }

  const full = days.filter((day) => day.sitting === offered.sitting);

  return {
    date: next,
    ...(full.length > 1 && { dayNumber: full.findIndex((day) => day.date === next) + 1 }),
    estimated,
  };
}

export function getNoSitting({
  blueprint,
  details,
  goalDate,
  today,
}: {
  blueprint: NoticeDayBlueprint | null;
  details: unknown;
  goalDate: string | null;
  today: string;
}): NoSitting | null {
  const tomorrow = getTomorrow(today);

  if (!blueprint || blueprint.ownerId !== null || goalDate === null || goalDate < tomorrow) {
    return null;
  }

  const { days, estimated } = readNoticeDays({ blueprint, details, goalDate, today });

  if (estimated || findLearnerSitting({ days, from: tomorrow, goalDate })) {
    return null;
  }

  const closest = findClosestSittings({ days, from: tomorrow, goalDate });

  return closest.length > 0
    ? {
        closest: closest.map((day) => day.date),
        month: `${goalDate.slice(0, "YYYY-MM".length)}-01`,
      }
    : null;
}

function getNextSitting({
  blueprint,
  goalDate,
  today,
}: {
  blueprint: NoticeDayBlueprint | null;
  goalDate: string | null;
  today: string;
}): string | null {
  if (!blueprint || blueprint.ownerId !== null || goalDate === null) {
    return null;
  }

  const from = [getTomorrow(goalDate), today].toSorted().at(-1) ?? today;

  const { days, estimated } = getExamEditionDays({
    edition: examEditionSchema.safeParse(blueprint.edition).data ?? null,
    examYear: null,
    from,
    sittingDays: countSittingDays(blueprint.structure),
  });

  const next = groupSittings(days).find((sitting) => (sitting[0]?.date ?? "") >= from);

  return estimated ? null : (next?.[0]?.date ?? null);
}

async function loadKeptNoticeDays(goalId: string): Promise<string[]> {
  const declined = await db.query.planChanges.findMany({
    columns: { payload: true },
    where: {
      RAW: (row) => jsonAt(row.payload, ["source"]).eq(NOTICE_SOURCE),
      plan: { goalId },
      status: "declined",
    },
  });

  return declined.flatMap((change) =>
    parsePlanChangePayload(change.payload).operations.flatMap((operation) =>
      operation.kind === "setNoticeDate" ? [operation.targetDate] : [],
    ),
  );
}

type NoticeDatesRequest = {
  blueprint?: NoticeDayBlueprint | null;
  goal: Pick<Goal, "details" | "examBlueprintId" | "id" | "kind">;
  goalDate: string | null;
  noticeDate: string | null;
  today: string;
};

/** A booked exam's day is the one its candidate booked, so no notice date is ever offered for it. */
export async function loadNoticeDates({
  blueprint: knownBlueprint,
  goal,
  goalDate,
  noticeDate,
  today,
}: NoticeDatesRequest): Promise<NoticeDates> {
  const details = isJsonObject(goal.details) ? goal.details : {};

  if (goal.kind !== "exam" || !goal.examBlueprintId || isBookedExam({ details, kind: goal.kind })) {
    return NO_NOTICE_DATES;
  }

  const [found, kept] = await Promise.all([
    knownBlueprint === undefined
      ? db.query.examBlueprints.findFirst({
          columns: { edition: true, ownerId: true, structure: true },
          where: { id: goal.examBlueprintId },
        })
      : knownBlueprint,
    loadKeptNoticeDays(goal.id),
  ]);

  const blueprint = found ?? null;

  return {
    day: getNoticeDay({ blueprint, details, goalDate, kept, noticeDate, today }),
    nextSitting: getNextSitting({ blueprint, goalDate, today }),
    noSitting: getNoSitting({ blueprint, details, goalDate, today }),
  };
}

export async function loadNoticeDay(request: NoticeDatesRequest): Promise<NoticeDay | null> {
  const { day } = await loadNoticeDates(request);
  return day;
}
