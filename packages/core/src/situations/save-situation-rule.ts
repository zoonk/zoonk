import "server-only";
import { isOnSteps } from "../library/simulations/situation-shape-parts";
import { type Situation } from "../library/steps/contract/simulation-content";
import { findStepWorld, storeWorld } from "./_utils/situation-world-rows";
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

export async function saveSituationRule({
  goalId,
  input,
}: {
  goalId: string;
  input: SaveSituationRuleInput;
}): Promise<SaveSituationRuleResult> {
  const parsed = saveSituationRuleSchema.safeParse(input);
  const found = await findStepWorld({ goalId, stepId: parsed.data?.stepId ?? null });

  if (found.status !== "ready") {
    return found;
  }

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const rule = toRule(found.step.situation, parsed.data);
  const { world } = found;

  if (!rule) {
    return { status: "invalid" };
  }

  if (!world) {
    return { status: "ignored" };
  }

  const next = {
    ...world,
    rules: [rule, ...world.rules.filter((item) => item.slot !== rule.slot)].slice(
      0,
      MAX_WORLD_RULES,
    ),
  };

  await storeWorld({ goalId: found.goalId, userId: found.userId, world: next });
  return { status: "saved", world: next };
}
