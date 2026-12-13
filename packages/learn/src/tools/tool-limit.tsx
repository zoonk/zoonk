"use client";

import { toHelpLimit } from "../_components/comes-back-words";
import {
  type HelpLimit,
  HelpLimitNotice,
  type MindMapLimit,
  MindMapLimitNotice,
} from "../_components/help-limit-notice";
import { LimitRow } from "../_components/limit-row";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { useGoalLimitText } from "../onboarding/goal-errors";
import { type GoalLimit } from "../onboarding/onboarding-actions";

export type ToolLimit =
  | { kind: "explanations"; limit: GoalLimit }
  | { kind: "maps"; limit: MindMapLimit };

/** An explanation's cap as the app's limits know it; a refusal that isn't one says only its words. */
function toExplanationCap({ availableAt, reason, receivedAt }: GoalLimit): HelpLimit | null {
  if (reason === "dailyExplanations") {
    return { period: "day", status: "limitReached", tier: "free" };
  }

  if (reason === "monthlyExplanations") {
    return toHelpLimit({ availableAt, period: "rolling30Days", receivedAt, tier: "free" });
  }

  return null;
}

function GoalRefusalRow({ limit }: { limit: GoalLimit }) {
  const said = useGoalLimitText(limit);

  return (
    <LimitRow said={<span className={said.hidden ? "invisible" : undefined}>{said.text}</span>} />
  );
}

/**
 * A free tool's cap under its box, drawn as every limit is (`LimitRow`): what ran out, when more
 * comes back and the one way on, the same for the map maker and Ask a question.
 */
export function ToolLimitNotice({ limit }: { limit: ToolLimit }) {
  const routes = useLearnRoutes();

  if (limit.kind === "maps") {
    return <MindMapLimitNotice limit={limit.limit} linkComponent={LearnLink} routes={routes} />;
  }

  const cap = toExplanationCap(limit.limit);

  return cap ? (
    <HelpLimitNotice kind="explanations" limit={cap} linkComponent={LearnLink} routes={routes} />
  ) : (
    <GoalRefusalRow limit={limit.limit} />
  );
}
