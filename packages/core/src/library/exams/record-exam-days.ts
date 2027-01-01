import "server-only";
import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { isBookedExam } from "../../view-models/onboarding/onboarding-steps";
import { type ExamDate, type ExamEdition, examEditionSchema } from "./blueprint-contract";
import {
  type StatedExamDays,
  hasNoExamDayAhead,
  isNewerBasis,
  toStatedExamDays,
} from "./exam-days-check";
import { isOfficialHost } from "./exam-days-host";
import { WITH_EXAM, toExamReading } from "./exam-reading";
import { readBlueprintContent, toDateColumns } from "./save-exam-blueprint";
import { requireExamWording } from "./words/exam-publication";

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
/** How long a Check now or daily sweep lookup holds its claim. */
export const WEEKLY_INTERVAL_DAYS = 1;

/** Learners booking their own day get nothing from the organizer's timetable. */
async function hasOrganizerDayGoals(examBlueprintId: string): Promise<boolean> {
  const goals = await db.query.goals.findMany({
    columns: { details: true },
    limit: GOALS_CHECKED,
    orderBy: { id: "asc" },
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

  const { rowCount } = await db.execute<never>(sql`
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
        OR (edition->'expectedFrom'->>'claimedAt')::timestamptz <= ${claimedBefore.toISOString()}::timestamptz
      )
  `);

  return rowCount === 1;
}

/** Why a lookup wouldn't run whatever the claim says, read the same way by the workflow and staff. */
export type ExamDaysSkip = "dayAhead" | "noOrganizerDays" | "ownExam";

export async function findLookupSkip({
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
  const blueprint = await db.query.examBlueprints.findFirst({
    where: { id: examBlueprintId },
    with: WITH_EXAM,
  });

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
    country: blueprint.exam.country,
    exam: formatExamName(toExamReading(blueprint)),
    language: blueprint.language,
    year: edition.year,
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

type ExamDaysFound = NonNullable<NonNullable<ExamEdition["expectedFrom"]>["found"]>;

function toFound({
  sourceId,
  stated,
}: {
  sourceId: string | null;
  stated: StatedExamDays | null;
}): ExamDaysFound {
  if (!stated || !sourceId) {
    return "nothing";
  }

  return stated.status === "official" ? "official" : "estimate";
}

/** A replayed recording reports what it found again, so the plans it owes still follow it. */
function applyFinding({
  checkedAt,
  edition,
  sourceHash,
  sourceId,
  stated,
}: {
  checkedAt: string;
  edition: ExamEdition;
  sourceHash: string | null;
  sourceId: string | null;
  stated: StatedExamDays | null;
}): { change: ExamDaysChange; edition: ExamEdition } {
  const basis = edition.expectedFrom?.dates ?? [];

  const found = toFound({ sourceId, stated });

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

    // The basis stands in for the notice's days only while the notice has none of its own.
    const grouping =
      examDays.length === 0 ? { oneDatePerCandidate: stated.oneDatePerCandidate } : {};

    if (isNewer) {
      return { change: "basis", edition: { ...edition, ...grouping, expectedFrom } };
    }

    return { change: hasSameDays(stated.days, basis) ? "basis" : null, edition: checked };
  }

  if (hasSameDays(stated.days, examDays)) {
    return { change: "days", edition: checked };
  }

  if (!hasNoExamDayAhead({ edition, now: new Date(checkedAt) })) {
    return { change: null, edition: checked };
  }

  const isRead = edition.sourceIds?.includes(sourceId);
  const sourceIds = isRead ? edition.sourceIds : [...(edition.sourceIds ?? []), sourceId];

  // The next reading reads this document too, so it's one of the stored reading's documents.
  const annexHashes =
    isRead || !sourceHash || !edition.annexHashes
      ? edition.annexHashes
      : { ...edition.annexHashes, [sourceId]: sourceHash };

  const dates = withExamDays({ days: stated.days, edition });

  return {
    change: "days",
    edition: {
      ...checked,
      annexHashes,
      dates,
      oneDatePerCandidate: stated.oneDatePerCandidate,
      sourceIds,
    },
  };
}

/** The document's text, when it's on the exam's own sites or a government's; else nothing vouches. */
async function readOfficialText({
  examBlueprintId,
  sourceId,
}: {
  examBlueprintId: string;
  sourceId: string;
}): Promise<{ contentHash: string; text: string | null } | null> {
  const [source, blueprint] = await Promise.all([
    db.query.sources.findFirst({
      columns: { contentHash: true, extractedText: true, url: true },
      where: { id: sourceId },
    }),
    db.query.examBlueprints.findFirst({
      columns: { edition: true },
      where: { id: examBlueprintId },
      with: { source: { columns: { url: true } } },
    }),
  ]);

  const edition = examEditionSchema.safeParse(blueprint?.edition).data;

  const read = await db.query.sources.findMany({
    columns: { url: true },
    where: { id: { in: edition?.sourceIds ?? [] } },
  });

  const knownUrls = [
    edition?.noticeUrl ?? null,
    blueprint?.source?.url ?? null,
    ...read.map((item) => item.url),
  ];

  return source && isOfficialHost({ knownUrls, url: source.url })
    ? { contentHash: source.contentHash, text: source.extractedText }
    : null;
}

/**
 * Internal workflow bridge: the blueprint and source must come from the run that looked the days
 * up. Writes the days only when the stored document states each one as found.
 */
export async function recordExamDays({
  deferred,
  examBlueprintId,
  finding,
  sourceId,
}: {
  deferred?: readonly string[];
  examBlueprintId: string;
  finding: ExamDaysFinding;
  sourceId: string | null;
}): Promise<ExamDaysChange> {
  const now = new Date();

  const official =
    sourceId && finding.status !== "unknown"
      ? await readOfficialText({ examBlueprintId, sourceId })
      : null;

  const text = official?.text ?? null;

  const change = await db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);
    const blueprint = await tx.query.examBlueprints.findFirst({ where: { id: examBlueprintId } });

    if (!blueprint) {
      return null;
    }

    const { edition } = readBlueprintContent(blueprint);

    const stated =
      finding.status === "unknown" || !sourceId
        ? null
        : toStatedExamDays({ edition, finding, language: blueprint.language, now, sourceId, text });

    const applied = applyFinding({
      checkedAt: now.toISOString(),
      edition,
      sourceHash: official?.contentHash ?? null,
      sourceId,
      stated,
    });

    foundRow(
      await tx
        .update(tables.examBlueprints)
        .set({
          edition: applied.edition,
          ...(applied.change === "days" ? toDateColumns({ edition: applied.edition }) : {}),
        })
        .where(eq(tables.examBlueprints.id, examBlueprintId))
        .returning({ id: tables.examBlueprints.id }),
    );

    if (applied.change) {
      await requireExamWording(tx, examBlueprintId, { deferred, published: true });
    }

    return applied.change;
  });

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
  return change;
}
