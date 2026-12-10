import "server-only";
import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { getAdminAccess } from "../../users/get-admin-access";
import { isBookedExam } from "../../view-models/onboarding/onboarding-steps";
import { lockPlanBlueprintWrite, writePlanInputs } from "../_utils/plan-input-write";
import { type ExamDate, type ExamEdition, examEditionSchema } from "./blueprint-contract";
import {
  type StatedExamDays,
  hasNoExamDayAhead,
  isNewerBasis,
  toStatedExamDays,
} from "./exam-days-check";
import { isOfficialHost } from "./exam-days-host";
import { readBlueprintContent, toDateColumns } from "./save-exam-blueprint";

export type ExamDaysLookup = {
  board: string | null;
  country: string | null;
  exam: string;
  language: string;
  year: number | null;
};

/** What a recording changed: the exam's own days, the basis estimates come from, or nothing. */
export type ExamDaysChange = "basis" | "days" | null;

const GOALS_CHECKED = 50;
const RESEARCH_INTERVAL_DAYS = 7;
const WEEKLY_INTERVAL_DAYS = 1;

/** Learners booking their own day get nothing from the organizer's timetable. */
async function hasOrganizerDayGoals(examBlueprintId: string): Promise<boolean> {
  const goals = await prisma.goal.findMany({
    select: { details: true },
    take: GOALS_CHECKED,
    where: { examBlueprintId, kind: "exam", status: "active" },
  });

  return goals.some(
    (goal) =>
      !isBookedExam({ details: isJsonObject(goal.details) ? goal.details : {}, kind: "exam" }),
  );
}

/** Claims the lookup by stamping it, so learners joining at once pay for one. */
async function claimExamDaysLookup({
  examBlueprintId,
  weekly,
}: {
  examBlueprintId: string;
  weekly: boolean;
}): Promise<boolean> {
  const now = new Date();
  const interval = weekly ? WEEKLY_INTERVAL_DAYS : RESEARCH_INTERVAL_DAYS;
  const claimedBefore = new Date(now.getTime() - interval * MS_PER_DAY);

  const claimed = await prisma.$executeRaw`
    UPDATE exam_blueprints
    SET edition = jsonb_set(
      COALESCE(edition, '{}'::jsonb),
      '{expectedFrom}',
      CASE
        WHEN jsonb_typeof(edition->'expectedFrom') = 'object' THEN edition->'expectedFrom'
        ELSE '{"dates": []}'::jsonb
      END || jsonb_build_object('claimedAt', ${now.toISOString()}::text)
    )
    WHERE id = ${examBlueprintId}::uuid
      AND (
        edition->'expectedFrom'->>'claimedAt' IS NULL
        OR (edition->'expectedFrom'->>'claimedAt')::timestamptz <= ${claimedBefore}
      )
  `;

  return claimed === 1;
}

/** Why a lookup wouldn't run whatever the claim says, read the same way by the workflow and staff. */
type ExamDaysSkip = "dayAhead" | "noOrganizerDays" | "ownExam";

async function findLookupSkip({
  blueprint,
  edition,
  now,
}: {
  blueprint: { id: string; ownerId: string | null };
  edition: ExamEdition;
  now: Date;
}): Promise<ExamDaysSkip | null> {
  if (blueprint.ownerId) {
    return "ownExam";
  }

  if (!hasNoExamDayAhead({ edition, now })) {
    return "dayAhead";
  }

  return (await hasOrganizerDayGoals(blueprint.id)) ? null : "noOrganizerDays";
}

/**
 * Internal workflow bridge. Null when the shared exam's notice already has a day ahead, no learner
 * waits on the organizer's days, or another run looked the days up lately.
 */
export async function findExamDaysLookup({
  examBlueprintId,
  weekly = false,
}: {
  examBlueprintId: string;
  weekly?: boolean;
}): Promise<ExamDaysLookup | null> {
  const blueprint = await prisma.examBlueprint.findUnique({ where: { id: examBlueprintId } });

  if (!blueprint) {
    return null;
  }

  const { edition } = readBlueprintContent(blueprint);

  if (
    (await findLookupSkip({ blueprint, edition, now: new Date() })) ||
    !(await claimExamDaysLookup({ examBlueprintId, weekly }))
  ) {
    return null;
  }

  return {
    board: blueprint.board,
    country: blueprint.country,
    exam: formatExamName(blueprint),
    language: blueprint.language,
    year: edition.year,
  };
}

type ExamDaysFound = NonNullable<NonNullable<ExamEdition["expectedFrom"]>["found"]>;

/** What staff see of an exam's days lookup: the last one, and whether Check now runs the next. */
export type ExamDaysLookupView = {
  checkedAt: Date | null;
  /** The days the last lookup found: the edition's own, or the basis of an estimate. */
  days: string[];
  found: ExamDaysFound | null;
  next:
    | { status: "ready" }
    | { at: Date; status: "waiting" }
    | { reason: ExamDaysSkip | "examPassed"; status: "skipped" };
  /** A lookup claimed after the last finished one: running now, or stopped before it recorded. */
  startedAt: Date | null;
};

function toFoundDays({ edition, found }: { edition: ExamEdition; found: ExamDaysFound | null }) {
  if (found === "official") {
    return edition.dates.filter((date) => date.kind === "exam").map((date) => date.date);
  }

  if (found === "estimate") {
    return (edition.expectedFrom?.dates ?? [])
      .filter((date) => date.kind === "exam")
      .map((date) => date.date);
  }

  return [];
}

/** For the admin exam page: the same conditions `findExamDaysLookup` claims under for Check now. */
export async function getExamDaysLookupForAdmin(
  examBlueprintId: string,
): Promise<ExamDaysLookupView | null> {
  if ((await getAdminAccess()) !== "ready") {
    return null;
  }

  const blueprint = await prisma.examBlueprint.findUnique({ where: { id: examBlueprintId } });

  if (!blueprint) {
    return null;
  }

  const now = new Date();
  const { edition } = readBlueprintContent(blueprint);
  const lookup = edition.expectedFrom;
  const checkedAt = lookup?.checkedAt ? new Date(lookup.checkedAt) : null;
  const claimedAt = lookup?.claimedAt ? new Date(lookup.claimedAt) : null;
  const found = checkedAt ? (lookup?.found ?? null) : null;
  // Check now looks for the next notice once the exam's day has passed, never for this one's days.
  const skip =
    (await findLookupSkip({ blueprint, edition, now })) ??
    (blueprint.examDate ? "examPassed" : null);
  const claimEnds = claimedAt
    ? new Date(claimedAt.getTime() + WEEKLY_INTERVAL_DAYS * MS_PER_DAY)
    : null;

  const next: ExamDaysLookupView["next"] = skip
    ? { reason: skip, status: "skipped" }
    : claimEnds && claimEnds > now
      ? { at: claimEnds, status: "waiting" }
      : { status: "ready" };

  return {
    checkedAt,
    days: toFoundDays({ edition, found }),
    found,
    next,
    startedAt: claimedAt && (!checkedAt || claimedAt > checkedAt) ? claimedAt : null,
  };
}

function withExamDays({ days, edition }: { days: ExamDate[]; edition: ExamEdition }) {
  return [...edition.dates.filter((date) => date.kind !== "exam"), ...days].toSorted(
    (first, second) => first.date.localeCompare(second.date),
  );
}

function listDays(dates: readonly ExamDate[]): string {
  return dates
    .map((date) => date.date)
    .toSorted()
    .join(",");
}

function hasSameDays(first: readonly ExamDate[], second: readonly ExamDate[]): boolean {
  return first.length > 0 && listDays(first) === listDays(second);
}

/** A replayed recording reports what it found again, so the plans it owes still follow it. */
function applyFinding({
  checkedAt,
  edition,
  sourceId,
  stated,
}: {
  checkedAt: string;
  edition: ExamEdition;
  sourceId: string | null;
  stated: StatedExamDays | null;
}): { change: ExamDaysChange; edition: ExamEdition } {
  const basis = edition.expectedFrom?.dates ?? [];

  const found: ExamDaysFound =
    stated && sourceId ? (stated.status === "official" ? "official" : "estimate") : "nothing";

  const checked = {
    ...edition,
    expectedFrom: { ...edition.expectedFrom, checkedAt, dates: basis, found },
  };

  const examDays = edition.dates.filter((date) => date.kind === "exam");

  if (!stated || !sourceId) {
    return { change: null, edition: checked };
  }

  if (stated.status !== "official") {
    const isNewer = isNewerBasis({ next: stated.days, stored: basis });

    const expectedFrom = {
      ...checked.expectedFrom,
      dates: stated.days,
      earlier: [
        ...(checked.expectedFrom.earlier ?? []),
        ...basis.filter((day) => day.kind === "exam"),
      ],
    };

    if (isNewer) {
      return { change: "basis", edition: { ...edition, expectedFrom } };
    }

    return { change: hasSameDays(stated.days, basis) ? "basis" : null, edition: checked };
  }

  if (hasSameDays(stated.days, examDays)) {
    return { change: "days", edition: checked };
  }

  if (!hasNoExamDayAhead({ edition, now: new Date(checkedAt) })) {
    return { change: null, edition: checked };
  }

  const sourceIds = [...new Set([...(edition.sourceIds ?? []), sourceId])];
  const dates = withExamDays({ days: stated.days, edition });

  return { change: "days", edition: { ...checked, dates, sourceIds } };
}

/** The document's text, when it's on the exam's own sites or a government's; else nothing vouches. */
async function readOfficialText({
  examBlueprintId,
  sourceId,
}: {
  examBlueprintId: string;
  sourceId: string;
}): Promise<string | null> {
  const [source, blueprint] = await Promise.all([
    prisma.source.findUnique({
      select: { extractedText: true, url: true },
      where: { id: sourceId },
    }),
    prisma.examBlueprint.findUnique({
      select: { edition: true, source: { select: { url: true } } },
      where: { id: examBlueprintId },
    }),
  ]);

  const edition = examEditionSchema.safeParse(blueprint?.edition).data;

  const read = await prisma.source.findMany({
    select: { url: true },
    where: { id: { in: edition?.sourceIds ?? [] } },
  });

  const knownUrls = [
    edition?.noticeUrl ?? null,
    blueprint?.source?.url ?? null,
    ...read.map((item) => item.url),
  ];

  return source && isOfficialHost({ knownUrls, url: source.url }) ? source.extractedText : null;
}

/**
 * Internal workflow bridge: the blueprint and source must come from the run that looked the days
 * up. Writes the days only when the stored document states each one as found.
 */
export async function recordExamDays({
  examBlueprintId,
  finding,
  sourceId,
}: {
  examBlueprintId: string;
  finding: ExamDaysFinding;
  sourceId: string | null;
}): Promise<ExamDaysChange> {
  const now = new Date();

  const text =
    sourceId && finding.status !== "unknown"
      ? await readOfficialText({ examBlueprintId, sourceId })
      : null;

  const change = await writePlanInputs(async (tx) => {
    await lockPlanBlueprintWrite(tx, examBlueprintId);
    const blueprint = await tx.examBlueprint.findUnique({ where: { id: examBlueprintId } });

    if (!blueprint) {
      return null;
    }

    const { edition } = readBlueprintContent(blueprint);

    const stated =
      finding.status === "unknown" || !sourceId
        ? null
        : toStatedExamDays({ edition, finding, language: blueprint.language, now, sourceId, text });

    const applied = applyFinding({ checkedAt: now.toISOString(), edition, sourceId, stated });

    await tx.examBlueprint.update({
      data: {
        edition: applied.edition,
        ...(applied.change === "days" ? toDateColumns({ edition: applied.edition }) : {}),
      },
      where: { id: examBlueprintId },
    });

    return applied.change;
  });

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
  return change;
}
