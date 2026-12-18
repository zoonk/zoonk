import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { isOnSteps } from "../library/simulations/situation-shape-parts";
import { type Situation } from "../library/steps/contract/simulation-content";
import {
  emptyWorld,
  findSituationStep,
  findWorld,
  storeWorld,
} from "./_utils/situation-world-rows";
import {
  type SaveSituationRuleInput,
  type SituationWorld,
  type SituationWorldRule,
  saveSituationRuleSchema,
} from "./contract";

const MAX_WORLD_RULES = 3;

export type SaveSituationRuleResult =
  | { status: "saved"; world: SituationWorld }
  | { status: "ignored" | "invalid" | "notFound" | "unauthorized" };

function toRule(situation: Situation, input: SaveSituationRuleInput): SituationWorldRule | null {
  const slot = situation.ruleSlots.find((item) => item.id === input.slot);
  const trigger = slot?.triggers.find((item) => item.id === input.trigger);
  const action = slot?.actions.find((item) => item.id === input.action);
  const { value } = input;

  if (!slot || !trigger || !action) {
    return null;
  }

  const fits =
    value >= action.input.min && value <= action.input.max && isOnSteps(value, action.input);

  return fits
    ? {
        action: action.id,
        actionLabel: action.label,
        afterAmount: slot.words.afterAmount ?? null,
        beforeAction: slot.words.beforeAction,
        beforeTrigger: slot.words.beforeTrigger,
        slot: slot.id,
        stepId: input.stepId,
        trigger: trigger.id,
        triggerLabel: trigger.label,
        unit: action.input.unit,
        value,
      }
    : null;
}

/** Saves a rule the learner built from a situation's slot to their world, at most three, newest first. */
export async function saveSituationRule({
  goalId,
  input,
}: {
  goalId: string;
  input: SaveSituationRuleInput;
}): Promise<SaveSituationRuleResult> {
  const owned = await findOwnedGoal(goalId);
  const parsed = saveSituationRuleSchema.safeParse(input);

  if (owned.status !== "ready") {
    return owned;
  }

  const step = parsed.success
    ? await findSituationStep({ stepId: parsed.data.stepId, userId: owned.userId })
    : null;

  if (!parsed.success || !step) {
    return { status: "notFound" };
  }

  const rule = toRule(step.situation, parsed.data);
  const { world } = step.situation;

  if (!rule) {
    return { status: "invalid" };
  }

  if (!world) {
    return { status: "ignored" };
  }

  const stored =
    (await findWorld({ goalId: owned.goal.id, worldId: world.id })) ??
    emptyWorld({ ...step.situation, world });

  const next = {
    ...stored,
    rules: [rule, ...stored.rules.filter((item) => item.slot !== rule.slot)].slice(
      0,
      MAX_WORLD_RULES,
    ),
  };

  await storeWorld({ goalId: owned.goal.id, userId: owned.userId, world: next });
  return { status: "saved", world: next };
}
