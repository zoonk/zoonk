import {
  type ExpressionFunctionName,
  expressionConstantValue,
  expressionFunctions,
  withoutRoundingError,
} from "./expression-functions";
import { type WrittenMath } from "./expression-tokens";
import { type ExpressionNode, type ParsedExpression, parseExpression } from "./parse-expression";

export type ExpressionVariables = Readonly<Record<string, number>>;

export type EvaluateExpressionResult = { ok: true; value: number } | { ok: false; error: string };

type Failure = Extract<EvaluateExpressionResult, { ok: false }>;
type ValuesResult = { ok: true; values: number[] } | Failure;

function failure(error: string): Failure {
  return { error, ok: false };
}

function finite(value: number, description: string): EvaluateExpressionResult {
  return Number.isFinite(value)
    ? { ok: true, value }
    : failure(`${description} is not a finite number for these values`);
}

function evaluateVariable(name: string, variables: ExpressionVariables): EvaluateExpressionResult {
  const value = Object.hasOwn(variables, name) ? variables[name] : undefined;

  if (value === undefined) {
    return failure(`Unknown variable "${name}"`);
  }

  return finite(value, `Variable "${name}"`);
}

function applyOperator(operator: string, left: number, right: number): number {
  const inputSize = Math.max(Math.abs(left), Math.abs(right));

  switch (operator) {
    case "+":
      return withoutRoundingError(left + right, inputSize);
    case "-":
      return withoutRoundingError(left - right, inputSize);
    case "*":
      return left * right;
    case "/":
      return left / right;
    case "^":
      return left ** right;
    default:
      return Number.NaN;
  }
}

function evaluateAll(
  nodes: readonly ExpressionNode[],
  variables: ExpressionVariables,
): ValuesResult {
  return nodes.reduce<ValuesResult>(
    (result, node) => {
      if (!result.ok) {
        return result;
      }

      const evaluated = evaluateNode(node, variables);

      return evaluated.ok ? { ok: true, values: [...result.values, evaluated.value] } : evaluated;
    },
    { ok: true, values: [] },
  );
}

function evaluateCall(
  name: ExpressionFunctionName,
  args: readonly ExpressionNode[],
  variables: ExpressionVariables,
): EvaluateExpressionResult {
  const evaluated = evaluateAll(args, variables);

  if (!evaluated.ok) {
    return evaluated;
  }

  return finite(expressionFunctions[name].apply(evaluated.values), `${name}(...)`);
}

function evaluateBinary(
  node: Extract<ExpressionNode, { kind: "binary" }>,
  variables: ExpressionVariables,
): EvaluateExpressionResult {
  const operands = evaluateAll([node.left, node.right], variables);

  if (!operands.ok) {
    return operands;
  }

  const [left = Number.NaN, right = Number.NaN] = operands.values;

  const description =
    node.operator === "/" && right === 0 ? "Division by zero" : `"${node.operator}"`;

  return finite(applyOperator(node.operator, left, right), description);
}

function evaluateNode(
  node: ExpressionNode,
  variables: ExpressionVariables,
): EvaluateExpressionResult {
  switch (node.kind) {
    case "number":
      return finite(node.value, "Number");
    case "constant":
      return { ok: true, value: expressionConstantValue(node.name) };
    case "variable":
      return evaluateVariable(node.name, variables);
    case "negate": {
      const argument = evaluateNode(node.argument, variables);
      return argument.ok ? { ok: true, value: -argument.value } : argument;
    }
    case "binary":
      return evaluateBinary(node, variables);
    case "call":
      return evaluateCall(node.name, node.args, variables);
    default:
      return failure("Unsupported expression");
  }
}

/**
 * Returns `{ ok: false }` for unknown variables or domain errors; never throws. A zero result is
 * always +0, since -sin(π) would otherwise read "−0".
 */
export function evaluateExpression(
  expression: ParsedExpression,
  variables: ExpressionVariables = {},
): EvaluateExpressionResult {
  const result = evaluateNode(expression.ast, variables);
  return result.ok && result.value === 0 ? { ok: true, value: 0 } : result;
}

export function evaluateFormula(
  source: string,
  variables: ExpressionVariables = {},
  written?: WrittenMath,
): EvaluateExpressionResult {
  const parsed = parseExpression(source, written);

  return parsed.ok
    ? evaluateExpression(parsed.expression, variables)
    : failure(parsed.error.message);
}
