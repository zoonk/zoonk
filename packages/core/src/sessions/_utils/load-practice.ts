import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type Item, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { interleaveByWeight } from "@zoonk/utils/interleave";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { loadLastAnswers, loadRightAnswers } from "../../learner/_utils/answer-per-item";
import { getSkillRetrievability } from "../../learner/fsrs-scheduler";
import { getFieldRank, getItemAudienceFilter } from "../../library/items/item-field";
import { listItemSetsForSkills } from "../../library/items/item-sets";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { type AreaShare } from "../../plans/_utils/exam-subject-shares";
import { type DifficultyBias } from "../../plans/path/plan-state";
import { PRACTICE_MINUTES_PER_QUESTION } from "../block-minutes";
import { mixCourseStartPractice } from "./course-start-practice";
import { NO_PRACTICE_CLAIMS, type PracticeClaims } from "./practice-claims";
import { listAskedSets, takePracticeQuestions, toSetUnits } from "./practice-sets";
import { getPracticeItemFilter } from "./session-items";

const FOCUS_TURNS = 2;

/** Recent answers test short-term recognition, so wait a full day before repeating them in practice. */
const RECENTLY_ANSWERED_MS = MS_PER_DAY;

type PracticeCandidate = Pick<
  Item,
  "difficulty" | "examBlueprintId" | "field" | "id" | "skillId"
> & { lastAnsweredAt: Date | null };

type PracticeUnit = PracticeCandidate & { questions: PracticeItem[] };

function compareDifficulty({
  a,
  b,
  difficultyBias,
}: {
  a: PracticeCandidate;
  b: PracticeCandidate;
  difficultyBias: DifficultyBias;
}): number {
  if (difficultyBias === "standard") {
    return 0;
  }

  const gap = (a.difficulty ?? 0) - (b.difficulty ?? 0);
  return difficultyBias === "harder" ? -gap : gap;
}

function comparePractice({
  a,
  b,
  difficultyBias,
  examBlueprintId,
  field,
}: {
  a: PracticeCandidate;
  b: PracticeCandidate;
  difficultyBias: DifficultyBias;
  examBlueprintId: string | null;
  field: string | null;
}): number {
  const examA = examBlueprintId && a.examBlueprintId === examBlueprintId ? 0 : 1;
  const examB = examBlueprintId && b.examBlueprintId === examBlueprintId ? 0 : 1;

  if (examA !== examB) {
    return examA - examB;
  }

  const fieldGap =
    getFieldRank({ field, itemField: a.field }) - getFieldRank({ field, itemField: b.field });

  if (fieldGap !== 0) {
    return fieldGap;
  }

  const difficulty = compareDifficulty({ a, b, difficultyBias });

  if (difficulty !== 0) {
    return difficulty;
  }

  return (a.lastAnsweredAt?.getTime() ?? 0) - (b.lastAnsweredAt?.getTime() ?? 0);
}

function compareDayPractice({
  a,
  b,
  repeatOnlyMissed,
  ...rules
}: Parameters<typeof comparePractice>[0] & { repeatOnlyMissed: boolean }): number {
  const unseenFirst = repeatOnlyMissed
    ? Number(a.lastAnsweredAt !== null) - Number(b.lastAnsweredAt !== null)
    : 0;

  return unseenFirst || comparePractice({ a, b, ...rules });
}

/** What a question on the topic is worth: its share of the exam times the chance it's missed now; an unfixed mistake counts as not knowing it. */
function getPracticeWeight({
  focused,
  missed,
  recall,
  share,
}: {
  focused: boolean;
  missed: boolean;
  recall: number;
  share: number;
}): number {
  const gap = missed ? 1 : 1 - recall;
  return share * gap * (focused ? FOCUS_TURNS : 1);
}

/** An area's share goes to the topics it can practice now, so a sparse bank doesn't shrink it; topics without one get the average. */
function getShareOf({
  askable,
  skillAreaShares,
}: {
  askable: readonly string[];
  skillAreaShares: ReadonlyMap<string, AreaShare> | null;
}) {
  const known = askable.flatMap((skillId) => skillAreaShares?.get(skillId) ?? []);
  const sizes = Map.groupBy(known, (entry) => entry.area);
  const shareOf = (entry: AreaShare) => entry.share / (sizes.get(entry.area)?.length ?? 1);

  const fallback =
    known.length > 0 ? known.reduce((sum, entry) => sum + shareOf(entry), 0) / known.length : 1;

  return (skillId: string) => {
    const entry = skillAreaShares?.get(skillId);
    return entry ? shareOf(entry) : fallback;
  };
}

function orderPracticeSkills({
  claims,
  firstSkillIds,
  focusSkillIds,
  skills,
}: {
  claims: PracticeClaims;
  firstSkillIds: ReadonlySet<string>;
  focusSkillIds: ReadonlySet<string>;
  skills: readonly { skillId: string; weight: number }[];
}): string[] {
  const isFirst = (skillId: string) => Number(firstSkillIds.has(skillId));
  const isFocused = (skillId: string) => Number(focusSkillIds.has(skillId));

  // Rotate claims awaiting confirmation; studied skills must remain ordered by what a question earns.
  const getLastAsked = (skillId: string) =>
    claims.first.has(skillId) || claims.last.has(skillId)
      ? (claims.lastAsked.get(skillId) ?? 0)
      : 0;

  const getTurn = (skillId: string) => {
    if (claims.first.has(skillId)) {
      return 0;
    }

    return claims.last.has(skillId) ? 2 : 1;
  };

  return skills
    .toSorted(
      (a, b) =>
        isFirst(b.skillId) - isFirst(a.skillId) ||
        isFocused(b.skillId) - isFocused(a.skillId) ||
        getTurn(a.skillId) - getTurn(b.skillId) ||
        getLastAsked(a.skillId) - getLastAsked(b.skillId) ||
        b.weight - a.weight,
    )
    .map((row) => row.skillId);
}

/** Never repeats an answer from the last day; review days prioritize unseen questions and repeat only misses. */
export type PracticeItem = {
  singleCourseReview?: boolean;
  itemId: string;
  setId?: string;
  skillId: string;
};

export async function loadPracticeItems({
  claims = NO_PRACTICE_CLAIMS,
  difficultyBias,
  everySkill = false,
  includeUnstudied = everySkill,
  examBlueprintId,
  firstSkillIds = new Set(),
  focusSkillIds = new Set(),
  excludeItemIds,
  field,
  listeningSkillIds = new Set(),
  maxMinutes,
  now,
  picks,
  repeatOnlyMissed = false,
  skillIds,
  skillAreaShares = null,
  tx = prisma,
  typed,
  userId,
}: {
  /** Include unconfirmed claims even when their lessons are absent from the plan. */
  claims?: PracticeClaims;
  difficultyBias: DifficultyBias;
  /** Ask every goal topic, studied or not, one whole group each before any second one, past `maxMinutes` when the topics need it. */
  everySkill?: boolean;
  includeUnstudied?: boolean;
  /** Reserve priority practice for subjects whose written lessons are not ready. */
  firstSkillIds?: ReadonlySet<string>;
  /** Focused topics get two turns for every other topic's one on review days. */
  focusSkillIds?: ReadonlySet<string>;
  examBlueprintId: string | null;
  excludeItemIds: ReadonlySet<string>;
  /** The goal's field (work and career goals): its questions come first, other fields' never. */
  field: string | null;
  /** Text passages cannot substitute for listening; use voiced recordings or wait. */
  listeningSkillIds?: ReadonlySet<string>;
  maxMinutes: number;
  now: Date;
  picks: readonly OptionSelect[];
  /** Prefer unseen questions and repeat only previously missed ones. */
  repeatOnlyMissed?: boolean;
  skillIds: readonly string[];
  /** Each topic's area share of the exam (`getSkillAreaShares`); null weighs every area the same. */
  skillAreaShares?: ReadonlyMap<string, AreaShare> | null;
  tx?: TransactionClient;
  typed: boolean;
  userId: string;
}): Promise<PracticeItem[]> {
  const claimed = new Set([...claims.first, ...claims.last]);
  const pool = [...new Set([...skillIds, ...claimed, ...firstSkillIds])];

  const [studied, mistakes] = await readDatabaseFacts(
    tx,
    () => tx.learnerSkill.findMany({ where: { reps: { gt: 0 }, skillId: { in: pool }, userId } }),
    () =>
      tx.mistake.findMany({
        distinct: ["skillId"],
        select: { skillId: true },
        where: { ...openVisibleMistakeWhere, skillId: { in: pool }, userId },
      }),
  );

  const studiedBySkill = new Map(studied.map((row) => [row.skillId, row]));
  const missed = new Set(mistakes.map((mistake) => mistake.skillId));

  const unstudied = pool.filter(
    (skillId) =>
      (includeUnstudied || claimed.has(skillId) || firstSkillIds.has(skillId)) &&
      !studiedBySkill.has(skillId),
  );

  const candidates = [...unstudied, ...pool.filter((skillId) => studiedBySkill.has(skillId))];

  const [items, sets] = await readDatabaseFacts(
    tx,
    () =>
      tx.item.findMany({
        orderBy: { id: "asc" },
        select: { difficulty: true, examBlueprintId: true, field: true, id: true, skillId: true },
        where: {
          ...getPracticeItemFilter({ typed }),
          skillId: { in: candidates.filter((skillId) => !listeningSkillIds.has(skillId)) },
          ...getItemAudienceFilter({ examBlueprintId, field, picks, userId }),
        },
      }),
    () =>
      listItemSetsForSkills({
        examBlueprintId,
        practice: { picks },
        skillIds: candidates,
        tx,
        userId,
      }),
  );

  const itemIds = [...items, ...sets.flatMap((set) => set.items)].map((item) => item.id);

  const [lastAnswers, answeredRight] = await readDatabaseFacts(
    tx,
    () => loadLastAnswers({ itemIds, tx, userId }),
    () => (repeatOnlyMissed ? loadRightAnswers({ itemIds, tx, userId }) : new Set<string>()),
  );

  const isAsked = (itemId: string) =>
    !excludeItemIds.has(itemId) &&
    !answeredRight.has(itemId) &&
    (lastAnswers.get(itemId)?.getTime() ?? 0) <= now.getTime() - RECENTLY_ANSWERED_MS;

  const askedSets = listAskedSets({ isAsked, listeningSkillIds, sets });

  const askable = candidates.filter(
    (skillId) =>
      items.some((item) => item.skillId === skillId && isAsked(item.id)) ||
      askedSets.some((set) => set.skillIds.includes(skillId)),
  );

  const shareOf = getShareOf({ askable, skillAreaShares });

  const weighed = candidates.map((skillId) => {
    const memory = studiedBySkill.get(skillId);

    const weight = getPracticeWeight({
      focused: focusSkillIds.has(skillId),
      missed: missed.has(skillId),
      recall: memory ? (getSkillRetrievability({ memory, now }) ?? 0) : 0,
      share: shareOf(skillId),
    });

    return { skillId, weight };
  });

  const ordered = orderPracticeSkills({ claims, firstSkillIds, focusSkillIds, skills: weighed });
  const weightOf = new Map(weighed.map((skill) => [skill.skillId, skill.weight]));
  const rules = { difficultyBias, examBlueprintId, field, repeatOnlyMissed };

  // Unconfirmed claims need one question, not a whole set; listening recordings are indivisible.
  const perSkill = ordered.map((skillId) => {
    const isOne = claimed.has(skillId) && !everySkill;

    return [
      ...toSetUnits({ isOne, listeningSkillIds, ordered, sets: askedSets, skillId }),
      ...items
        .filter((item) => item.skillId === skillId && isAsked(item.id))
        .map((item): PracticeUnit => ({
          ...item,
          lastAnsweredAt: lastAnswers.get(item.id) ?? null,
          questions: [{ itemId: item.id, skillId: item.skillId }],
        })),
    ]
      .toSorted((a, b) => compareDayPractice({ a, b, ...rules }))
      .slice(0, isOne ? 1 : undefined);
  });

  const units = interleaveByWeight(
    perSkill.map((skillUnits, index) => ({
      items: skillUnits,
      weight: weightOf.get(ordered[index] ?? "") ?? 0,
    })),
  );

  const coverage = everySkill
    ? perSkill.reduce((sum, [first]) => sum + (first?.questions.length ?? 0), 0)
    : 0;

  const room = Math.max(Math.floor(maxMinutes / PRACTICE_MINUTES_PER_QUESTION), coverage);

  const practice = mixCourseStartPractice({
    courseStarts: claims.courseStarts ?? [],
    prerequisites: claims.prerequisites,
    room,
    studied: new Set(studiedBySkill.keys()),
    units,
  });

  return takePracticeQuestions({ practice, room });
}
