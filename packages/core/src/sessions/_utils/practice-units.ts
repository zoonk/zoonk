import { type Item } from "@zoonk/db";
import { getFieldRank } from "../../library/items/item-field";
import { type ItemSetPick } from "../../library/items/item-sets";
import { type DifficultyBias } from "../../plans/path/plan-state";
import { QUESTION_CAP } from "../question-cap";
import { listAskedSets, takePracticeQuestions, toSetUnits } from "./practice-sets";

export type PracticeItem = {
  singleCourseReview?: boolean;
  itemId: string;
  setId?: string;
  skillId: string;
};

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

export function compareDayPractice({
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

/** Questions back within the day: the ones last missed first, then the longest since answered. */
function compareRepeats({
  a,
  b,
  isMissed,
}: {
  a: PracticeUnit;
  b: PracticeUnit;
  isMissed: (itemId: string) => boolean;
}): number {
  const missed = (unit: PracticeUnit) =>
    Number(unit.questions.some((question) => isMissed(question.itemId)));

  return (
    missed(b) - missed(a) || (a.lastAnsweredAt?.getTime() ?? 0) - (b.lastAnsweredAt?.getTime() ?? 0)
  );
}

/** The questions a practice picks from, and the skills it asks about in order. */
type PracticeBank = {
  items: readonly Omit<PracticeCandidate, "lastAnsweredAt">[];
  lastAnswers: ReadonlyMap<string, Date>;
  listeningSkillIds: ReadonlySet<string>;
  ordered: readonly string[];
};

/** A skill's groups and lone questions, each a unit asked whole. `sets` holds only groups to ask. */
export function listPracticeUnits({
  bank: { items, lastAnswers, listeningSkillIds, ordered },
  isAsked,
  isOne = false,
  sets,
  skillId,
}: {
  bank: PracticeBank;
  isAsked: (itemId: string) => boolean;
  isOne?: boolean;
  sets: readonly ItemSetPick[];
  skillId: string;
}): PracticeUnit[] {
  return [
    ...toSetUnits({ isOne, listeningSkillIds, ordered, sets, skillId }),
    ...items
      .filter((item) => item.skillId === skillId && isAsked(item.id))
      .map((item) => ({
        ...item,
        lastAnsweredAt: lastAnswers.get(item.id) ?? null,
        questions: [{ itemId: item.id, skillId: item.skillId }],
      })),
  ];
}

/**
 * A block's closing practice: `practice`, then what was answered in the last day while there's room,
 * so a block whose lessons hold the only questions still has one. A group longer than the room, such
 * as a ten-question recording, is asked when nothing else fits.
 */
export function takeClosingPractice({
  answeredRight,
  bank,
  canAsk,
  isRecent,
  practice,
  room,
  sets,
}: {
  answeredRight: ReadonlySet<string>;
  bank: PracticeBank;
  canAsk: (itemId: string) => boolean;
  isRecent: (itemId: string) => boolean;
  practice: readonly PracticeItem[];
  room: number;
  sets: readonly ItemSetPick[];
}): PracticeItem[] {
  const recentSets = listAskedSets({
    isAsked: canAsk,
    listeningSkillIds: bank.listeningSkillIds,
    sets,
  }).filter((set) => set.items.some((item) => isRecent(item.id)));

  const isMissed = (itemId: string) => bank.lastAnswers.has(itemId) && !answeredRight.has(itemId);

  const repeats = bank.ordered
    .flatMap((skillId) =>
      listPracticeUnits({
        bank,
        isAsked: (itemId) => canAsk(itemId) && isRecent(itemId),
        sets: recentSets,
        skillId,
      }),
    )
    .toSorted((a, b) => compareRepeats({ a, b, isMissed }));

  const closing = [...practice, ...repeats.flatMap((unit) => unit.questions)];
  const fitting = takePracticeQuestions({ practice: closing, room });

  return fitting.length > 0
    ? fitting
    : takePracticeQuestions({ practice: closing, room: QUESTION_CAP });
}
