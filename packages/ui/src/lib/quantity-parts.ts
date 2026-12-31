type QuantityPart = { numeric: boolean; text: string };

/** A space between thousands is part of the number ("3 000" in French, "12 345" in Polish), and a range's dash joins its ends ("24%–41%"). */
const NUMBER_RUN =
  /(?<number>[~≈+\-−]?\d(?:[\d.,:]|[\u00A0\u202F](?=\d{3}(?!\d)))*(?:(?:[\u00A0\u202F]?%)?–\d[\d.,:]*)?(?:[\u00A0\u202F]?%|\+)?)/u;

export function splitQuantity(text: string): QuantityPart[] {
  return text
    .split(NUMBER_RUN)
    .filter((part) => part !== "")
    .map((part) => ({ numeric: /^[~≈+\-−]?\d/u.test(part), text: part }));
}
