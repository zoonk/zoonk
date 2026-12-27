const MAX_ROUND_DIGITS = 10;
const HALF_TURN_DEGREES = 180;

/**
 * No double is exactly 0.1 or π, so (0.1 + 0.2) − 0.3 leaves 5.6e-17 and sin(π) 1.2e-16 where the
 * answer is 0. A sum within one unit in the last place of its larger input, or a sine within one of
 * its angle, is within its inputs' rounding, so it can't be told from 0.
 */
export function withoutRoundingError(value: number, inputSize: number): number {
  return Math.abs(value) <= Number.EPSILON * inputSize ? 0 : value;
}

/**
 * Past this, the cutoff an angle's rounding allows would keep growing until it zeroed real values,
 * like sin(1e16) ≈ 0.78.
 */
const MAX_ROUNDED_ANGLE = 1e9;

function trig(apply: (radians: number) => number): (radians: number) => number {
  return (radians) =>
    withoutRoundingError(apply(radians), Math.min(Math.abs(radians), MAX_ROUNDED_ANGLE));
}

export const trigFunctions = { cos: trig(Math.cos), sin: trig(Math.sin), tan: trig(Math.tan) };

type ExpressionFunctionSpec = {
  apply: (args: readonly number[]) => number;
  maxArgs: number;
  minArgs: number;
};

function unary(apply: (value: number) => number): ExpressionFunctionSpec {
  return { apply: (args) => apply(args[0] ?? Number.NaN), maxArgs: 1, minArgs: 1 };
}

function roundTo(args: readonly number[]): number {
  const value = args[0] ?? Number.NaN;
  const digits = args[1] ?? 0;

  if (!Number.isInteger(digits) || digits < 0 || digits > MAX_ROUND_DIGITS) {
    return Number.NaN;
  }

  const factor = 10 ** digits;

  return Math.round(value * factor) / factor;
}

/** Excel's and Google Sheets' `LOG`: base 10 unless a base is given. */
function logInBase([value = Number.NaN, base = 10]: readonly number[]): number {
  if (base <= 0) {
    return Number.NaN;
  }

  return base === 10 ? Math.log10(value) : Math.log(value) / Math.log(base);
}

export const expressionFunctions = {
  abs: unary(Math.abs),
  acos: unary(Math.acos),
  asin: unary(Math.asin),
  atan: unary(Math.atan),
  cbrt: unary(Math.cbrt),
  ceil: unary(Math.ceil),
  cos: unary(trigFunctions.cos),
  deg: unary((radians) => (radians * HALF_TURN_DEGREES) / Math.PI),
  exp: unary(Math.exp),
  floor: unary(Math.floor),
  ln: unary(Math.log),
  log: unary(Math.log),
  log10: unary(Math.log10),
  log2: unary(Math.log2),
  log_base: { apply: logInBase, maxArgs: 2, minArgs: 1 },
  max: { apply: (args) => Math.max(...args), maxArgs: Number.POSITIVE_INFINITY, minArgs: 1 },
  min: { apply: (args) => Math.min(...args), maxArgs: Number.POSITIVE_INFINITY, minArgs: 1 },
  rad: unary((degrees) => (degrees * Math.PI) / HALF_TURN_DEGREES),
  round: { apply: roundTo, maxArgs: 2, minArgs: 1 },
  sign: unary(Math.sign),
  sin: unary(trigFunctions.sin),
  sqrt: unary(Math.sqrt),
  tan: unary(trigFunctions.tan),
} satisfies Record<string, ExpressionFunctionSpec>;

export type ExpressionFunctionName = keyof typeof expressionFunctions;

const expressionConstants = [
  ["e", Math.E],
  ["pi", Math.PI],
] as const;

export type ExpressionConstantName = (typeof expressionConstants)[number][0];

export function isExpressionFunctionName(name: string): name is ExpressionFunctionName {
  return Object.hasOwn(expressionFunctions, name);
}

export function isExpressionConstantName(name: string): name is ExpressionConstantName {
  return expressionConstants.some(([constant]) => constant === name);
}

export function expressionConstantValue(name: ExpressionConstantName): number {
  return expressionConstants.find(([constant]) => constant === name)?.[1] ?? Number.NaN;
}
