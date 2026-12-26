import { isExpressionConstantName, isExpressionFunctionName } from "./expression-functions";

export type ExpressionError = { message: string; position: number };
export type Failure = { error: ExpressionError; ok: false };

export type Token =
  | { kind: "end"; position: number }
  | { kind: "identifier"; name: string; position: number }
  | { kind: "number"; position: number; value: number }
  | { kind: "symbol"; position: number; symbol: string };

export function isSymbol(token: Token, symbol: string): boolean {
  return token.kind === "symbol" && token.symbol === symbol;
}

/**
 * A formula a learner types, read with the names it may use. `math` reads it as written by hand:
 * `5(p + 2)`, `5p`, `2lw`, `(p + 2)(p - 1)`, `5 × p`, `πr²`, and `lw` as l times w when there's no
 * input named `lw`. `spreadsheet` reads it as a spreadsheet does, which needs `*` between factors
 * and whose `LOG` is in base 10. Both match a name typed in the other case when only one input fits (`a1` for `A1`).
 */
export type WrittenMath = { names: readonly string[]; notation: "math" | "spreadsheet" };

const SUPERSCRIPT_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/**
 * Scientific notation (`2e3`) reads an `e` or `E` after a number as "times ten to", unless the
 * formula has an input by that name, where `2E` means 2 times E.
 */
function tokenPattern(written?: WrittenMath): RegExp {
  const exponents = ["E", "e"].filter((letter) => !written?.names.includes(letter)).join("");
  const exponent = exponents ? `(?:[${exponents}][+-]?\\d+)?` : "";

  return new RegExp(
    String.raw`(?<space>\s+)|(?<number>(?:\d+\.?\d*|\.\d+)${exponent})|(?<identifier>[A-Z_a-z]\w*)|(?<symbol>[(),*+/^-])|(?<superscript>[${SUPERSCRIPT_DIGITS}]+)|(?<written>[×·⋅÷−π])|(?<invalid>.)`,
    "gu",
  );
}

const multiply = (position: number): Token[] => [{ kind: "symbol", position, symbol: "*" }];

const writtenTokens = new Map<string, (position: number) => Token[]>([
  ["×", multiply],
  ["·", multiply],
  ["⋅", multiply],
  ["÷", (position) => [{ kind: "symbol", position, symbol: "/" }]],
  ["−", (position) => [{ kind: "symbol", position, symbol: "-" }]],
  ["π", (position) => [{ kind: "identifier", name: "pi", position }]],
]);

/** `x²³` is x to the 23rd, as written: the digits together make one exponent. */
function superscriptPower(digits: string, position: number): Token[] {
  const value = Number(
    digits.replaceAll(/./gu, (digit) => String(SUPERSCRIPT_DIGITS.indexOf(digit))),
  );

  return [
    { kind: "symbol", position, symbol: "^" },
    { kind: "number", position, value },
  ];
}

export function fail(position: number, message: string): Failure {
  return { error: { message, position }, ok: false };
}

function toToken(match: RegExpExecArray): Token[] {
  const { identifier, number, superscript, symbol, written } = match.groups ?? {};
  const position = match.index;

  if (number) {
    return [{ kind: "number", position, value: Number(number) }];
  }

  if (identifier) {
    return [{ kind: "identifier", name: identifier, position }];
  }

  if (superscript) {
    return superscriptPower(superscript, position);
  }

  if (written) {
    return writtenTokens.get(written)?.(position) ?? [];
  }

  return symbol ? [{ kind: "symbol", position, symbol }] : [];
}

export function tokenize(
  source: string,
  written?: WrittenMath,
): { ok: true; tokens: Token[] } | Failure {
  const matches = [...source.matchAll(tokenPattern(written))];

  const invalid = matches.find(
    ({ groups }) =>
      groups?.invalid !== undefined ||
      (written?.notation !== "math" &&
        (groups?.written !== undefined || groups?.superscript !== undefined)),
  );

  if (invalid) {
    return fail(invalid.index, `Unexpected character "${invalid[0]}"`);
  }

  return {
    ok: true,
    tokens: [
      ...matches.flatMap((match) => toToken(match)),
      { kind: "end", position: source.length },
    ],
  };
}

function isFunctionName(name: string): boolean {
  return isExpressionFunctionName(name.toLowerCase());
}

function isReservedName(name: string): boolean {
  return isFunctionName(name) || isExpressionConstantName(name);
}

type NameSplit = { memo: Map<number, string[][]>; name: string; names: readonly string[] };

/** Up to two ways to write `name` from `start` as known names back to back. */
function splitsFrom(start: number, split: NameSplit): string[][] {
  const { memo, name, names } = split;

  if (start === name.length) {
    return [[]];
  }

  const cached = memo.get(start);

  if (cached) {
    return cached;
  }

  const splits = names
    .filter((known) => known.length > 0 && name.startsWith(known, start))
    .flatMap((known) => splitsFrom(start + known.length, split).map((rest) => [known, ...rest]))
    .slice(0, 2);

  memo.set(start, splits);
  return splits;
}

/** A name the formula can't use as written, read as the one input it can only mean. */
function resolveName(name: string, { names, notation }: WrittenMath): string[] {
  if (notation === "spreadsheet" && name.toLowerCase() === "log") {
    return ["log_base"];
  }

  if (names.includes(name) || isReservedName(name)) {
    return [name];
  }

  const sameLetters = names.filter((known) => known.toLowerCase() === name.toLowerCase());

  if (sameLetters.length === 1) {
    return sameLetters;
  }

  const splits = notation === "math" ? splitsFrom(0, { memo: new Map(), name, names }) : [];
  return splits.length === 1 ? (splits[0] ?? [name]) : [name];
}

function resolveNames(tokens: readonly Token[], written: WrittenMath): Token[] {
  return tokens.flatMap((token): Token[] =>
    token.kind === "identifier"
      ? resolveName(token.name, written).map((name) => ({ ...token, name }))
      : [token],
  );
}

function endsFactor(token: Token, next: Token): boolean {
  if (token.kind === "identifier") {
    return !(isFunctionName(token.name) && isSymbol(next, "("));
  }

  return token.kind === "number" || isSymbol(token, ")");
}

function startsFactor(token: Token): boolean {
  return token.kind === "identifier" || isSymbol(token, "(");
}

/** Matches names to the inputs and, in math, writes out the products it leaves out (`5(p + 2)`, `2lw`). */
export function readWrittenTokens(tokens: readonly Token[], written: WrittenMath): Token[] {
  const resolved = resolveNames(tokens, written);

  if (written.notation === "spreadsheet") {
    return resolved;
  }

  return resolved.flatMap((token, index): Token[] => {
    const next = resolved[index + 1];

    return next && endsFactor(token, next) && startsFactor(next)
      ? [token, { kind: "symbol", position: next.position, symbol: "*" }]
      : [token];
  });
}
