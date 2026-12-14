import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";

export type PlanBases = NonNullable<PlanPathFields["bases"]>;
export type PlanBase = PlanBases["items"][number];
export type BaseChoice = PlanBase["choice"];

function lessonsFor(base: PlanBase, choice: BaseChoice): number {
  if (base.studied) {
    return choice === "deep" ? Math.max(0, base.lessons.deep - base.lessons.essential) : 0;
  }

  return choice === "skip" ? 0 : base.lessons[choice];
}

/** The lessons the bases hold at each one's choice, without the ones already studied. */
export function countBaseLessons(
  bases: readonly PlanBase[],
  choiceOf: (base: PlanBase) => BaseChoice,
): number {
  return bases.reduce((sum, base) => sum + lessonsFor(base, choiceOf(base)), 0);
}

export function chooseFor(item: PlanBase, choice: BaseChoice): BaseChoice {
  return item.choices.includes(choice) ? choice : item.choice;
}

function listOpen(items: readonly PlanBase[]): readonly PlanBase[] {
  const open = items.filter((item) => !item.studied);
  return open.length > 0 ? open : items;
}

export function getSharedChoice(
  items: readonly PlanBase[],
  choiceOf: (base: PlanBase) => BaseChoice,
): BaseChoice | null {
  const choices = new Set(listOpen(items).map((item) => choiceOf(item)));
  const [only] = choices;

  if (choices.size !== 1 || !only) {
    return null;
  }

  return items.every((item) => chooseFor(item, only) === choiceOf(item)) ? only : null;
}
