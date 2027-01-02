const NUMBER = /[-−]?\d(?:[\d.,\u00A0\u202F']*\d)?/gu;

const GROUPED =
  /^[-−]?[1-9]\d{0,2}(?:(?<group>[.,\u00A0\u202F'])\d{3})(?:\k<group>\d{3})*(?:[.,]\d+)?$/u;

/** As India groups them: the last three digits, then pairs. */
const PAIRED = /^[-−]?[1-9]\d?(?:,\d{2})+,\d{3}(?:\.\d+)?$/u;

/**
 * A number as a file writes it, in either convention: "12,600" and "12.600" are both twelve thousand
 * six hundred, "3,5" and "3.5" both three and a half, and "0.125" an eighth. Null when it reads as neither.
 */
export function parseWrittenNumber(text: string): number | null {
  const compact = text.trim().replace("−", "-");
  const group = PAIRED.test(compact) ? "," : GROUPED.exec(compact)?.groups?.group;
  const plain = group ? compact.replaceAll(group, "") : compact;
  const value = Number(plain.replace(",", "."));

  return plain === "" || Number.isNaN(value) ? null : value;
}

export function listWrittenNumbers(text: string): string[] {
  return text.match(NUMBER) ?? [];
}
