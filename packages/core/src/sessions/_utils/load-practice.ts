import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { interleaveByWeight } from "@zoonk/utils/interleave";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { loadLastAnswers, loadRightAnswers } from "../../learner/_utils/answer-per-item";
import { getSkillRetrievability } from "../../learner/fsrs-scheduler";
import { getItemAudienceFilter } from "../../library/items/item-field";
import { listItemSetsForSkills } from "../../library/items/item-sets";
import { type QuestionBank } from "../../library/items/question-bank";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { type AreaShare } from "../../plans/_utils/exam-subject-shares";
import { type DifficultyBias } from "../../plans/path/plan-state";
import { PRACTICE_MINUTES_PER_QUESTION } from "../block-minutes";
import { listAskedSets, takePracticeQuestions } from "./practice-sets";
import {
  type PracticeItem,
  comparePractice,
  listPracticeUnits,
  takeClosingPractice,
} from "./practice-units";
import { getPracticeItemFilter } from "./session-items";

/** Recent answers test short-term recognition, so wait a full day before repeating them in practice. */
const RECENTLY_ANSWERED_MS = MS_PER_DAY;

/** What a question on the topic is worth: its share of the exam times the chance it's missed now; an unfixed mistake counts as not knowing it. */
function getPracticeWeight({
  missed,
  recall,
  share,
}: {
  missed: boolean;
  recall: number;
  share: number;
}): number {
  const gap = missed ? 1 : 1 - recall;
  return share * gap;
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

function loadMissedSkills({
  skillIds,
  tx,
  userId,
}: {
  skillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}) {
  return tx
    .selectDistinct({ skillId: tables.mistakes.skillId })
    .from(tables.mistakes)
    .where(
      matching.mistakes({ ...openVisibleMistakeWhere, skillId: { in: [...skillIds] }, userId }),
    );
}

/** Never repeats an answer from the last day, unless `closesBlock`. */
export async function loadPracticeItems({
  bank: questionBank,
  difficultyBias,
  everySkill = false,
  includeUnstudied = everySkill,
  examBlueprintId,
  excludeItemIds,
  field,
  closesBlock = false,
  listeningSkillIds = new Set(),
  maxMinutes,
  now,
  picks,
  skillIds,
  skillAreaShares = null,
  tx = db,
  typed,
  userId,
}: {
  bank: QuestionBank;
  difficultyBias: DifficultyBias;
  /** Ask every goal topic, studied or not, one whole group each before any second one, past `maxMinutes` when the topics need it. */
  everySkill?: boolean;
  includeUnstudied?: boolean;
  examBlueprintId: string | null;
  excludeItemIds: ReadonlySet<string>;
  /** The goal's field (work and career goals): its questions come first, other fields' never. */
  field: string | null;
  /**
   * A block's closing practice, which its lessons' own questions are enough for: ones answered in the
   * last day take the room the others leave, and a group too long for the room is asked alone.
   */
  closesBlock?: boolean;
  /** Text passages cannot substitute for listening; use voiced recordings or wait. */
  listeningSkillIds?: ReadonlySet<string>;
  maxMinutes: number;
  now: Date;
  picks: readonly OptionSelect[];
  skillIds: readonly string[];
  /** Each topic's area share of the exam (`getSkillAreaShares`); null weighs every area the same. */
  skillAreaShares?: ReadonlyMap<string, AreaShare> | null;
  tx?: TransactionClient;
  typed: boolean;
  userId: string;
}): Promise<PracticeItem[]> {
  const pool = [...new Set(skillIds)];

  const [studied, mistakes] = await readDatabaseFacts(
    tx,
    () =>
      tx.query.learnerSkills.findMany({
        where: { reps: { gt: 0 }, skillId: { in: [...pool] }, userId },
      }),
    () => loadMissedSkills({ skillIds: pool, tx, userId }),
  );

  const studiedBySkill = new Map(studied.map((row) => [row.skillId, row]));
  const missed = new Set(mistakes.map((mistake) => mistake.skillId));

  const unstudied = pool.filter((skillId) => includeUnstudied && !studiedBySkill.has(skillId));

  const candidates = [...unstudied, ...pool.filter((skillId) => studiedBySkill.has(skillId))];

  const [items, sets] = await readDatabaseFacts(
    tx,
    () =>
      tx.query.items.findMany({
        columns: { difficulty: true, examBlueprintId: true, field: true, id: true, skillId: true },
        orderBy: { id: "asc" },
        where: {
          ...getPracticeItemFilter({ typed }),
          skillId: { in: candidates.filter((skillId) => !listeningSkillIds.has(skillId)) },
          ...getItemAudienceFilter({ bank: questionBank, examBlueprintId, field, picks, userId }),
        },
      }),
    () =>
      listItemSetsForSkills({
        bank: questionBank,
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
    () => (closesBlock ? loadRightAnswers({ itemIds, tx, userId }) : new Set<string>()),
  );

  const canAsk = (itemId: string) => !excludeItemIds.has(itemId);

  const isRecent = (itemId: string) =>
    (lastAnswers.get(itemId)?.getTime() ?? 0) > now.getTime() - RECENTLY_ANSWERED_MS;

  const isAsked = (itemId: string) => canAsk(itemId) && !isRecent(itemId);

  const askedSets = listAskedSets({ isAsked, listeningSkillIds, sets });

  const askable = candidates.filter(
    (skillId) =>
      items.some((item) => item.skillId === skillId && isAsked(item.id)) ||
      askedSets.some((set) => set.skillIds.includes(skillId)),
  );

  const shareOf = getShareOf({ askable, skillAreaShares });

  const weighed = candidates
    .map((skillId) => {
      const memory = studiedBySkill.get(skillId);

      const weight = getPracticeWeight({
        missed: missed.has(skillId),
        recall: memory ? (getSkillRetrievability({ memory, now }) ?? 0) : 0,
        share: shareOf(skillId),
      });

      return { skillId, weight };
    })
    .toSorted((a, b) => b.weight - a.weight);

  const ordered = weighed.map((skill) => skill.skillId);
  const rules = { difficultyBias, examBlueprintId, field };
  const bank = { items, lastAnswers, listeningSkillIds, ordered };

  const perSkill = ordered.map((skillId) =>
    listPracticeUnits({ bank, isAsked, sets: askedSets, skillId }).toSorted((a, b) =>
      comparePractice({ a, b, ...rules }),
    ),
  );

  const units = interleaveByWeight(
    perSkill.map((skillUnits, index) => ({
      items: skillUnits,
      weight: weighed[index]?.weight ?? 0,
    })),
  );

  const coverage = everySkill
    ? perSkill.reduce((sum, [first]) => sum + (first?.questions.length ?? 0), 0)
    : 0;

  const room = Math.max(Math.floor(maxMinutes / PRACTICE_MINUTES_PER_QUESTION), coverage);

  const practice = units.flatMap((unit) => unit.questions);

  return closesBlock
    ? takeClosingPractice({ answeredRight, bank, canAsk, isRecent, practice, room, sets })
    : takePracticeQuestions({ practice, room });
}
