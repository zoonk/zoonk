import { editProse } from "./code-fence";
import { mapTextCells } from "./markdown-table";
import { type MathSpan, findMath } from "./math-spans";
import { MONEY_MARK } from "./money-marks";

const AMOUNT = String.raw`\d{1,3}(?:[.,   ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;

const SIGN_AFTER_MARK = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?<mark>${MONEY_MARK})(?<gap>\s?)(?<sign>[-−–])(?<amount>${AMOUNT})(?!\d)`,
  "gu",
);

const SIGNED_AMOUNT = /^\s?[-−–]\d/u;
const MARK_LETTER = /\p{Lu}/u;
const FORMULA_END = /[\p{Ll}\d})]/u;

/**
 * Until its sign moves, the player can open a formula at a signed price: at "R$-200" whatever
 * follows, and at a bare "$-40" when the closing `$` is another signed price ("($-40) or ($-30)").
 */
function opensAtSignedPrice(cell: string, span: MathSpan): boolean {
  if (span.display || cell[span.start] !== "$" || !SIGNED_AMOUNT.test(cell.slice(span.start + 1))) {
    return false;
  }

  return (
    MARK_LETTER.test(cell[span.start - 1] ?? "") ||
    (SIGNED_AMOUNT.test(cell.slice(span.end)) && !FORMULA_END.test(cell[span.end - 2] ?? ""))
  );
}

function findFormulas(cell: string, from = 0): MathSpan[] {
  const found = findMath(cell.slice(from));

  if (!found) {
    return [];
  }

  const span = { ...found, end: found.end + from, start: found.start + from };

  return opensAtSignedPrice(cell, span)
    ? findFormulas(cell, span.start + 1)
    : [span, ...findFormulas(cell, span.end)];
}

function repairCell(cell: string): string {
  const formulas = findFormulas(cell);

  return [...cell.matchAll(SIGN_AFTER_MARK)].toReversed().reduce((repaired, match) => {
    const { amount = "", gap = "", mark = "", sign = "" } = match.groups ?? {};
    const start = match.index;
    const end = start + match[0].length;
    const isInFormula = formulas.some((formula) => formula.start < end && start < formula.end);

    return isInFormula
      ? repaired
      : `${repaired.slice(0, start)}${sign}${mark}${gap}${amount}${repaired.slice(end)}`;
  }, cell);
}

/**
 * No locale writes the minus between the money mark and the amount ("R$ -2.000,00"). Only the sign
 * moves in front of the mark; the amount stays exactly as written, since a sign repair must never
 * change what the amount says. Code and formulas keep their text as written, so `$-3x = 12$` stays
 * a formula, read line by line and cell by cell as the player reads it.
 */
export function repairNegativeMoney({ text }: { text: string }): string {
  return editProse(text, (prose) => mapTextCells(prose, repairCell));
}
