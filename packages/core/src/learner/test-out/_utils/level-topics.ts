import "server-only";
import { type Goal, type TransactionClient, and, jsonAt, or, prisma, related } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { levelTestOutLevelSchema } from "../../../language/level-test/level-test-contract";
import {
  readLevelTestAttempts,
  readLevelTestSummary,
} from "../../../language/level-test/read-level-test-summary";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getItemAudienceFilter, hasPublicMaterial } from "../../../library/items/item-field";
import { withItemSet } from "../../../library/items/item-relations";
import { toItemSetView } from "../../../library/items/item-sets";
import { type QuestionBank } from "../../../library/items/question-bank";
import { loadUndoneTestOuts } from "../../../plans/_utils/undone-test-outs";
import { parsePlacementItem } from "../../placement/_utils/placement-items";
import { pickTopicQuestions } from "./topic-questions";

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
  tx = prisma,
  userId,
}: LevelAvailability & { levels: readonly TestOutLevel[] }) {
  const lessons = await tx.orm.public.PlanItem.where({ kind: "lesson", status: "todo" })
    .where((item) => item.plan.some({ goalId }))
    .orderBy((item) => item.position.asc())
    .select("id")
    .include("lesson", (rows) =>
      rows.select("id").include("skills", (tags) =>
        tags
          .where((tag) => tag.skill.some((skill) => skill.cefrLevel.in([...levels])))
          .select("skillId")
          .include("skill", (skills) => skills.select("cefrLevel", "id")),
      ),
    )
    .all();

  const skills = new Map(
    lessons.flatMap(
      ({ lesson }) => lesson?.skills.map((tag) => [tag.skillId, related(tag.skill)] as const) ?? [],
    ),
  );

  if (skills.size === 0) {
    return [];
  }

  const today = getDateInTimeZone({ date: now, timeZone });

  const [undone, misses] = await Promise.all([
    loadUndoneTestOuts(goalId, { timeZone, tx }),
    tx.orm.public.Attempt.where({ fromLesson: false, isCorrect: false, userId })
      .where((attempt) =>
        and(
          attempt.itemId.isNotNull(),
          attempt.localDate.gte(today),
          attempt.skillId.in([...skills.keys()]),
        ),
      )
      .select("skillId")
      .distinct("skillId")
      .all(),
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
  const open = await (input.tx ?? prisma).orm.public.TestOut.where((row) =>
    and(
      row.finishedAt.isNull(),
      row.goalId.eq(input.goalId),
      row.level.isNotNull(),
      row.userId.eq(input.userId),
    ),
  )
    .orderBy((row) => row.createdAt.desc())
    .select("level")
    .first();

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
  tx = prisma,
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

  const lessonOffer = await tx.orm.public.LearningEvent.where((learningEvent, tools) =>
    and(
      jsonAt(tools, learningEvent.contentIds, ["placementOffer"]).eq({
        goalId,
        kind: "levelTestOut",
        level,
      }),
      learningEvent.kind.eq("lesson"),
      learningEvent.userId.eq(userId),
    ),
  )
    .select("id")
    .first();

  return lessonOffer !== null;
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
  const visible = libraryRowsVisibleTo(userId);

  return tx.orm.public.Item.where(getItemAudienceFilter({ bank, inSets: true }))
    .where((item) =>
      and(
        hasPublicMaterial(item),
        or(
          item.setId.isNull(),
          item.set.some((set) => hasPublicMaterial(set)),
        ),
        or(item.sourceId.isNull(), item.source.some(visible)),
        item.attempts.none({ userId }),
        item.format.in(["multipleChoice", "matchPairs", "order"]),
        item.retiredAt.isNull(),
        item.skill.some(visible),
        item.skillId.in([...skillIds]),
      ),
    )
    .orderBy((item) => item.id.asc())
    .with(withItemSet)
    .all();
}

function isListening(row: BankRow) {
  return row.set?.kind === "audio";
}

function isListeningReady(row: BankRow) {
  return isListening(row) && Boolean(toItemSetView({ item: row, reveal: false })?.listening?.audio);
}

/**
 * A level is checked on one reading topic and one listening topic, each with its own questions.
 * `questions` is empty until both have theirs; `listening` says whether a recording's questions are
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

  const pick = (listening: boolean) =>
    skillIds
      .map((skillId) => ({
        rows: pickTopicQuestions(
          (bySkill.get(skillId) ?? []).filter(
            (row) =>
              parsePlacementItem(row) !== null &&
              (listening ? isListeningReady(row) : !isListening(row)),
          ),
        ),
        skillId,
      }))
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

  return { listening: Boolean(listening), questions, unvoicedSetId };
}
