import "server-only";
import { type Goal, type TransactionClient, db, jsonAt, matching, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { levelTestOutLevelSchema } from "../../../language/level-test/level-test-contract";
import {
  readLevelTestAttempts,
  readLevelTestSummary,
} from "../../../language/level-test/read-level-test-summary";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getItemAudienceFilter, getPublicMaterialFilters } from "../../../library/items/item-field";
import { ITEM_SET_INCLUDE, toItemSetView } from "../../../library/items/item-sets";
import { type QuestionBank } from "../../../library/items/question-bank";
import { loadUndoneTestOuts } from "../../../plans/_utils/undone-test-outs";
import { parsePlacementItem } from "../../placement/_utils/placement-items";
import { countMissingQuestions, pickTopicQuestions } from "./topic-questions";

type TestOutLevel = (typeof levelTestOutLevelSchema.options)[number];

type LevelAvailability = {
  goalId: string;
  now?: Date;
  timeZone: string;
  tx?: TransactionClient;
  userId: string;
};

/** A level's topics still taught by lessons ahead, less those missed or put back today. */
async function listLevelTopics({
  goalId,
  levels,
  now = new Date(),
  timeZone,
  tx = db,
  userId,
}: LevelAvailability & { levels: readonly TestOutLevel[] }) {
  const lessons = await tx.query.planItems.findMany({
    columns: {},
    orderBy: { position: "asc" },
    where: { kind: "lesson", plan: { goalId }, status: "todo" },
    with: {
      lesson: {
        columns: {},
        with: {
          skills: {
            columns: {},
            where: { skill: { cefrLevel: { in: [...levels] } } },
            with: { skill: { columns: { cefrLevel: true, id: true } } },
          },
        },
      },
    },
  });

  const skills = new Map(
    lessons.flatMap(
      ({ lesson }) => lesson?.skills.map(({ skill }) => [skill.id, skill] as const) ?? [],
    ),
  );

  if (skills.size === 0) {
    return [];
  }

  const today = getDateInTimeZone({ date: now, timeZone });

  const [undone, misses] = await Promise.all([
    loadUndoneTestOuts(goalId, { timeZone, tx }),
    tx
      .selectDistinct({ skillId: tables.attempts.skillId })
      .from(tables.attempts)
      .where(
        matching.attempts({
          fromLesson: false,
          isCorrect: false,
          itemId: { isNotNull: true },
          localDate: { gte: today },
          skillId: { in: [...skills.keys()] },
          userId,
        }),
      ),
  ]);

  const blocked = new Set([
    ...misses.map(({ skillId }) => skillId),
    ...undone
      .filter(({ at }) => getDateInTimeZone({ date: at, timeZone }) >= today)
      .map(({ skillId }) => skillId),
  ]);

  return [...skills.values()].filter(({ id }) => !blocked.has(id));
}

export async function listLevelTopicIds({
  level,
  ...input
}: LevelAvailability & { level: TestOutLevel }) {
  const skills = await listLevelTopics({ ...input, levels: [level] });
  return skills.map(({ id }) => id);
}

/** The first of these levels with a topic a test-out could still skip. */
export async function availableLevelTestOut({
  levels,
  ...input
}: LevelAvailability & { levels: readonly TestOutLevel[] }): Promise<TestOutLevel | null> {
  if (levels.length === 0) {
    return null;
  }

  const skills = await listLevelTopics({ ...input, levels });
  return levels.find((level) => skills.some(({ cefrLevel }) => cefrLevel === level)) ?? null;
}

/** A level whose test-out the learner left open comes first, whatever happened since it started. */
export async function nextLevelTestOut({
  goal,
  ...input
}: LevelAvailability & { goal: Pick<Goal, "details"> }): Promise<TestOutLevel | null> {
  const open = await (input.tx ?? db).query.testOuts.findFirst({
    columns: { level: true },
    orderBy: { createdAt: "desc" },
    where: {
      finishedAt: { isNull: true },
      goalId: input.goalId,
      level: { isNotNull: true },
      userId: input.userId,
    },
  });

  const summary = readLevelTestSummary(goal);

  return (
    levelTestOutLevelSchema.safeParse(open?.level).data ??
    availableLevelTestOut({ ...input, levels: summary.eligibleTestOutLevels })
  );
}

export async function isLevelTestOutOffered({
  goal,
  goalId,
  level,
  timeZone,
  tx = db,
  userId,
}: LevelAvailability & { goal: Pick<Goal, "details">; level: TestOutLevel }): Promise<boolean> {
  const { attempt } = readLevelTestAttempts(goal);

  if (attempt && !attempt.result) {
    return false;
  }

  const shownInPlan = await nextLevelTestOut({ goal, goalId, timeZone, tx, userId });

  if (shownInPlan === level) {
    return true;
  }

  const lessonOffer = await tx.query.learningEvents.findFirst({
    columns: { id: true },
    where: {
      RAW: (row) =>
        jsonAt(row.contentIds, ["placementOffer"]).eq({ goalId, kind: "levelTestOut", level }),
      kind: "lesson",
      userId,
    },
  });

  return Boolean(lessonOffer);
}

type BankRow = Awaited<ReturnType<typeof loadLevelBank>>[number];

function loadLevelBank({
  bank,
  skillIds,
  tx,
  userId,
}: {
  bank: QuestionBank;
  skillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}) {
  return tx.query.items.findMany({
    ...ITEM_SET_INCLUDE,
    orderBy: { id: "asc" },
    where: {
      AND: [
        getItemAudienceFilter({ bank, inSets: true }),
        ...getPublicMaterialFilters(),
        { OR: [{ setId: { isNull: true } }, { set: { AND: getPublicMaterialFilters() } }] },
        { OR: [{ sourceId: { isNull: true } }, { source: libraryRowsVisibleTo(userId) }] },
      ],
      NOT: { attempts: { userId } },
      format: { in: ["multipleChoice", "matchPairs", "order"] },
      retiredAt: { isNull: true },
      skill: { ...libraryRowsVisibleTo(userId) },
      skillId: { in: [...skillIds] },
    },
  });
}

function isListening(row: BankRow) {
  return row.set?.kind === "audio";
}

function isListeningReady(row: BankRow) {
  return isListening(row) && Boolean(toItemSetView({ item: row, reveal: false })?.listening?.audio);
}

/**
 * A level is checked on one reading topic and one listening topic, each with its own questions.
 * `questions` is empty until both have theirs; `reading` and `listening` say which of them is
 * ready, and `unvoicedSetId` names a written recording still without its audio.
 */
export async function pickLevelQuestions({
  bank: questionBank,
  skillIds,
  tx,
  userId,
}: {
  bank: QuestionBank;
  skillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}) {
  const bank = await loadLevelBank({ bank: questionBank, skillIds, tx, userId });
  const bySkill = Map.groupBy(bank, ({ skillId }) => skillId);

  const usable = (skillId: string, listening: boolean) =>
    (bySkill.get(skillId) ?? []).filter(
      (row) =>
        parsePlacementItem(row) !== null && (listening ? isListeningReady(row) : !isListening(row)),
    );

  const pick = (listening: boolean) =>
    skillIds
      .map((skillId) => ({ rows: pickTopicQuestions(usable(skillId, listening)), skillId }))
      .find(({ rows }) => rows.length > 0);

  const reading = pick(false);
  const listening = pick(true);

  const unvoicedSetId =
    [
      ...Map.groupBy(
        bank.filter((row) => isListening(row) && row.set?.mediaAssetId === null),
        (row) => `${row.set?.id}:${row.skillId}`,
      ),
    ].find(([, rows]) => pickTopicQuestions(rows).length > 0)?.[1][0]?.set?.id ?? null;

  const questions =
    reading && listening
      ? [...reading.rows, ...listening.rows].map(({ id, skillId }) => ({ id, skillId }))
      : [];

  return {
    listening: Boolean(listening),
    /** How many reading questions a topic still lacks. */
    missingIn: (skillId: string) => countMissingQuestions(usable(skillId, false)),
    questions,
    reading: Boolean(reading),
    unvoicedSetId,
  };
}
