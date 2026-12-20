import { mapJsonStrings } from "@zoonk/utils/json";
import { moneySignGap } from "@zoonk/utils/math-answer";
import { MONEY_MARK } from "@zoonk/utils/money-marks";

const TRAILING_MONEY = new RegExp(
  String.raw`(?<![\p{L}\d.,])(?<amount>\d+(?:[.,]\d+|[ \u00A0\u202F]\d{3})*)[ \u00A0\u202F]*(?<sign>${MONEY_MARK})(?![\p{L}\d]|\s?\d)`,
  "gu",
);

/** Use the reading's currency layout, keeping the writer's digits and precision intact. */
export function repairFigureMoney(fields: unknown, language: string) {
  return mapJsonStrings(fields, (text) =>
    text.replaceAll(TRAILING_MONEY, (original, amount: string, sign: string) => {
      const gap = moneySignGap({ language, sign });
      return gap === null ? original : `${sign}${gap}${amount}`;
    }),
  );
}
