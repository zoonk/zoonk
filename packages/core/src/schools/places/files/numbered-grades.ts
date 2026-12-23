import { type Grade, type Localized } from "../place-schema";

/** Consecutive grades with the same name in every language but for {n}. */
export function numberedGrades({
  count,
  firstAge,
  firstNumber = 1,
  keyPrefix = "",
  name,
}: {
  count: number;
  firstAge: number;
  firstNumber?: number;
  keyPrefix?: string;
  name: Localized;
}): Grade[] {
  return Array.from({ length: count }, (_, index) => {
    const number = String(firstNumber + index);

    return {
      age: firstAge + index,
      key: `${keyPrefix}${number}`,
      name: Object.fromEntries(
        Object.entries(name).map(([language, text]) => [language, text.replace("{n}", number)]),
      ),
      short: number,
    };
  });
}
