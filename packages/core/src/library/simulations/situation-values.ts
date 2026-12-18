import { evaluateExpression } from "../activities/expression/evaluate-expression";
import { type ParsedExpression, parseExpression } from "../activities/expression/parse-expression";
import {
  type Situation,
  type SituationPredicate,
  type SituationUnit,
} from "../steps/contract/simulation-content";
import {
  type RunState,
  SITUATION_MARGIN,
  type SituationRunContext,
  SituationRunError,
} from "./situation-state";

const HALF = 0.5;

const parsedCache = new Map<string, ParsedExpression>();

function parsed(source: string): ParsedExpression {
  const cached = parsedCache.get(source);

  if (cached) {
    return cached;
  }

  const result = parseExpression(source);

  if (!result.ok) {
    throw new SituationRunError(`Formula "${source}": ${result.error.message}`);
  }

  parsedCache.set(source, result.expression);
  return result.expression;
}

export function evaluate(source: string, scope: Record<string, number>): number {
  const result = evaluateExpression(parsed(source), scope);

  if (!result.ok) {
    throw new SituationRunError(`Formula "${source}": ${result.error}`);
  }

  return result.value;
}

/** Half-even to the unit: 0.5 → 0, 1.5 → 2, 2.5 → 2, −2.5 → −2. */
export function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;

  if (fraction < HALF) {
    return floor;
  }

  if (fraction > HALF) {
    return floor + 1;
  }

  return floor % 2 === 0 ? floor : floor + 1;
}

/** Money and counts are whole units, rounded half-even; a measure stays real. */
export function toUnit(raw: number, unit: SituationUnit, state: RunState, what: string): number {
  if (unit.kind === "measure") {
    return raw;
  }

  if (Math.abs(raw - Math.floor(raw) - HALF) < SITUATION_MARGIN) {
    state.flags.push({ kind: "rounding", message: `${what} is ${raw}, at a rounding boundary` });
  }

  return roundHalfEven(raw) + 0;
}

function factValue(value: number | readonly number[], turn: number): number {
  return typeof value === "number" ? value : (value[Math.min(turn, value.length - 1)] ?? 0);
}

/** What a formula reads: facts at this turn, quantities now, move inputs, and `turn`. */
export function scopeOf(
  situation: Situation,
  state: RunState,
  context: SituationRunContext,
  extra: Readonly<Record<string, number>> = {},
): Record<string, number> {
  const facts = Object.fromEntries(
    situation.facts.map((fact) => [
      fact.id,
      factValue(context.facts?.[fact.id] ?? fact.value, state.turn),
    ]),
  );

  return { ...facts, ...state.values, ...extra, turn: state.turn };
}

type ComparisonOp = Exclude<SituationPredicate["op"], "all" | "any">;

function compare(op: ComparisonOp, left: number, right: number, state: RunState): boolean {
  const exact = Number.isInteger(left) && Number.isInteger(right);
  const scale = Math.max(1, Math.abs(left), Math.abs(right));

  if (!exact && Math.abs(left - right) <= SITUATION_MARGIN * scale) {
    state.flags.push({
      kind: "margin",
      message: `${left} and ${right} are compared within the margin`,
    });
  }

  switch (op) {
    case "eq":
      return left === right;
    case "gt":
      return left > right;
    case "gte":
      return left >= right;
    case "lt":
      return left < right;
    case "lte":
      return left <= right;
    default:
      return op satisfies never;
  }
}

/** Every part is evaluated, so a near-boundary comparison is flagged even when another decides. */
export function holds(
  predicate: SituationPredicate,
  scope: Record<string, number>,
  state: RunState,
): boolean {
  if ("of" in predicate) {
    const results = predicate.of.map((inner) => holds(inner, scope, state));
    return predicate.op === "all" ? results.every(Boolean) : results.some(Boolean);
  }

  return compare(
    predicate.op,
    evaluate(predicate.left, scope),
    evaluate(predicate.right, scope),
    state,
  );
}
