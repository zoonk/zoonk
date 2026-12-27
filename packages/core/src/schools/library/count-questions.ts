import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { toIdKey } from "../../library/_utils/shared-rows";
import { countTestQuestions } from "../../library/items/practice-bank";
import { STAGES, getStageAge, isOldEnough } from "../work/old-enough";

type Counted = Awaited<ReturnType<typeof countTestQuestions>>[number];

/** Their own age's questions, or an easier age's when there's none, as a test picks them. */
function pickCounted(own: readonly Counted[], age: number): Counted[] {
  const stage = STAGES.find(
    (one) => isOldEnough({ age, stage: one }) && own.some((kind) => kind.stage === one),
  );

  return stage === undefined ? [] : own.filter((kind) => kind.stage === stage);
}

/**
 * How many questions a test for students of an age could ask on what each of these leads to. Those with none are
 * left out.
 */
export async function keepAskable<Item extends { skillIds: readonly string[] }>({
  ageOf,
  items,
}: {
  ageOf: (item: Item) => number | null;
  items: readonly Item[];
}): Promise<(Item & { questions: number })[]> {
  const counted = await countTestQuestions(toIdKey(items.flatMap(({ skillIds }) => skillIds)));
  const bySkill = Map.groupBy(counted, ({ skillId }) => skillId);

  return items.flatMap((item) => {
    const age = ageOf(item);

    const questions =
      age === null
        ? 0
        : item.skillIds
            .flatMap((id) => pickCounted(bySkill.get(id) ?? [], age))
            .reduce((sum, { count }) => sum + count, 0);

    return questions > 0 ? [{ ...item, questions }] : [];
  });
}

/** For whoever only looks around, the youngest readers somebody wrote about these skills for. Null with no questions. */
export async function findYoungestAsked(skillIds: readonly string[]): Promise<number | null> {
  const counted = await countTestQuestions(toIdKey(skillIds));
  const has = new Set<ContentStage | null>(counted.map(({ stage }) => stage));
  const stage = STAGES.findLast((one) => has.has(one));
  return stage === undefined ? null : getStageAge(stage);
}
