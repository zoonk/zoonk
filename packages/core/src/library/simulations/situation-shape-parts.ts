import {
  isExpressionConstantName,
  isExpressionFunctionName,
} from "../activities/expression/expression-functions";
import { parseExpression } from "../activities/expression/parse-expression";
import {
  type SituationEngine,
  type SituationInput,
  type SituationOperation,
  type SituationPredicate,
} from "../steps/contract/simulation-content";

export type SituationShapeIssue = { message: string; path: (number | string)[] };

export const TURN_VARIABLE = "turn";

const STEP_TOLERANCE = 1e-9;

export type Scope = { names: ReadonlySet<string>; path: (number | string)[] };

export function need(ok: boolean, message: string, path: Scope["path"]): SituationShapeIssue[] {
  return ok ? [] : [{ message, path }];
}

export function isReservedName(name: string): boolean {
  return (
    name === TURN_VARIABLE ||
    isExpressionFunctionName(name.toLowerCase()) ||
    isExpressionConstantName(name)
  );
}

function expressionIssues(source: string, scope: Scope): SituationShapeIssue[] {
  const parsed = parseExpression(source);

  if (!parsed.ok) {
    return [{ message: `Formula "${source}": ${parsed.error.message}`, path: scope.path }];
  }

  return parsed.expression.variables
    .filter((name) => name !== TURN_VARIABLE && !scope.names.has(name))
    .map((name) => ({
      message: `Formula "${source}" reads unknown name "${name}"`,
      path: scope.path,
    }));
}

export function predicateIssues(
  predicate: SituationPredicate,
  scope: Scope,
): SituationShapeIssue[] {
  if ("of" in predicate) {
    return predicate.of.flatMap((inner, index) =>
      predicateIssues(inner, { ...scope, path: [...scope.path, "of", index] }),
    );
  }

  return [...expressionIssues(predicate.left, scope), ...expressionIssues(predicate.right, scope)];
}

function knownQuantity(situation: SituationEngine, id: string, path: Scope["path"]) {
  return need(
    situation.quantities.some((item) => item.id === id),
    `Unknown quantity "${id}"`,
    path,
  );
}

function sameUnit(situation: SituationEngine, from: string, to: string): boolean {
  const unit = (id: string) => situation.quantities.find((item) => item.id === id)?.unit;
  return JSON.stringify(unit(from)) === JSON.stringify(unit(to));
}

function bodyIssues(
  operation: SituationOperation,
  scope: Scope,
  situation: SituationEngine,
): SituationShapeIssue[] {
  const { path } = scope;

  switch (operation.op) {
    case "set":
      return [
        ...expressionIssues(operation.value, scope),
        ...knownQuantity(situation, operation.quantity, path),
      ];
    case "add":
      return [
        ...expressionIssues(operation.amount, scope),
        ...knownQuantity(situation, operation.quantity, path),
      ];
    case "transfer":
      return [
        ...expressionIssues(operation.amount, scope),
        ...knownQuantity(situation, operation.from, path),
        ...knownQuantity(situation, operation.to, path),
        ...need(
          sameUnit(situation, operation.from, operation.to),
          "A transfer moves between quantities of one unit",
          path,
        ),
      ];
    case "schedule":
      return [
        ...expressionIssues(operation.amount, scope),
        ...expressionIssues(operation.count, scope),
        ...need(
          situation.records.some((record) => record.id === operation.record),
          `Unknown record "${operation.record}"`,
          path,
        ),
      ];
    case "reveal":
      return need(
        situation.facts.some((fact) => fact.id === operation.fact),
        `Unknown fact "${operation.fact}"`,
        path,
      );
    case "goto":
      return [];
    case "end":
      return need(
        situation.outcomes.some((outcome) => outcome.id === operation.outcome),
        `Unknown outcome "${operation.outcome}"`,
        path,
      );
    default:
      return operation satisfies never;
  }
}

export function operationIssues({
  inMove,
  operation,
  scope,
  situation,
}: {
  inMove: boolean;
  operation: SituationOperation;
  scope: Scope;
  situation: SituationEngine;
}): SituationShapeIssue[] {
  return [
    ...(operation.when ? predicateIssues(operation.when, scope) : []),
    ...bodyIssues(operation, scope, situation),
    ...need(
      inMove || (operation.op !== "goto" && operation.op !== "end"),
      "Only a move can go to another beat or end the run",
      scope.path,
    ),
  ];
}

export function isOnSteps(value: number, input: { min: number; step: number }): boolean {
  const steps = (value - input.min) / input.step;
  return Math.abs(steps - Math.round(steps)) <= STEP_TOLERANCE;
}

export function inputIssues(input: SituationInput, path: Scope["path"]): SituationShapeIssue[] {
  return [
    ...need(
      input.min !== input.max,
      `Input "${input.id}" has one value, so the learner sees a control that can't move: give it a range to pick from`,
      path,
    ),
    ...need(
      input.min <= input.max && isOnSteps(input.max, input),
      `Input "${input.id}" needs max - min to be whole steps`,
      path,
    ),
    ...need(
      input.start >= input.min && input.start <= input.max && isOnSteps(input.start, input),
      `Input "${input.id}" starts off its steps`,
      path,
    ),
  ];
}

export function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(?<name>[A-Za-z_]\w*)\}/gu)].map((match) => match.groups?.name ?? "");
}

export function baseNames(situation: Pick<SituationEngine, "facts" | "quantities">): string[] {
  return [
    ...situation.quantities.map((item) => item.id),
    ...situation.facts.map((item) => item.id),
  ];
}
