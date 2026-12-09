import { createHash } from "node:crypto";
import { type DeepenCard } from "../deepen-card-contract";
import { type PathEffect } from "../path/path-effect-contract";
import { type PlanOperation } from "../plan-contract";
import { type PlanChangeQuote } from "../plan-decision-contract";
import { type PlanEffect } from "../planner/plan-effect";
import { hashKeyed } from "./plan-inputs-key";

const QUOTE_LENGTH = 22;

export function getPathQuote(effect: PathEffect | undefined): string | null {
  return effect ? hashKeyed(effect) : null;
}

/**
 * A proposal's numbers can change while its plan version and study day stay the same (a refresh
 * that keeps the plan's lessons reprices it), so the quote is read from the numbers themselves.
 */
export function getPlanChangeQuote(
  effect: PlanEffect | null,
  deepen?: DeepenCard,
  operations?: readonly PlanOperation[],
): PlanChangeQuote {
  return createHash("sha256")
    .update(JSON.stringify(deepen ? { deepen, effect, operations } : effect))
    .digest("base64url")
    .slice(0, QUOTE_LENGTH);
}
