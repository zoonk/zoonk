import { type Item } from "@zoonk/db";
import { getFieldRank } from "../../library/items/item-field";
import { type ItemSetPick } from "../../library/items/item-sets";
import { type DifficultyBias } from "../../plans/path/plan-state";
import { toSetUnits } from "./practice-sets";

export type PracticeItem = { itemId: string; setId?: string; skillId: string };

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

export function comparePractice({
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

/** The questions a practice picks from, and the skills it asks about in order. */
type PracticeBank = {
  items: readonly Omit<PracticeCandidate, "lastAnsweredAt">[];
  lastAnswers: ReadonlyMap<string, Date>;
  listeningSkillIds: ReadonlySet<string>;
  ordered: readonly string[];
};

/** A skill's groups and lone questions, each a unit asked whole. `sets` holds only groups to ask. */
export function listPracticeUnits({
  bank: { items, lastAnswers, ordered },
  isAsked,
  sets,
  skillId,
}: {
  bank: PracticeBank;
  isAsked: (itemId: string) => boolean;
  sets: readonly ItemSetPick[];
  skillId: string;
}): PracticeUnit[] {
  return [
    ...toSetUnits({ ordered, sets, skillId }),
    ...items
      .filter((item) => item.skillId === skillId && isAsked(item.id))
      .map((item) => ({
        ...item,
        lastAnsweredAt: lastAnswers.get(item.id) ?? null,
        questions: [{ itemId: item.id, skillId: item.skillId }],
      })),
  ];
}
