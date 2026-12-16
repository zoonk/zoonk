import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { moneySignGap } from "@zoonk/utils/math-answer";

export type NumericUnit = { position: "prefix" | "suffix"; symbol: string };

function sharedLength(previous: string, next: string, edge: "start" | "end") {
  const limit = Math.min(previous.length, next.length);

  for (let offset = 0; offset < limit; offset += 1) {
    const index = edge === "start" ? offset : -offset - 1;

    if (previous.at(index) !== next.at(index)) {
      return offset;
    }
  }

  return limit;
}

export function moneyField(text: string, unit: NumericUnit | null, language: string) {
  const sign = unit?.position === "prefix" ? unit.symbol : "";
  const gap = moneySignGap({ language, sign });

  if (gap === null) {
    return { addon: unit, displayed: text, read: (input: string) => input };
  }

  const prefix = sign + gap;

  const displayed =
    text && text.replace(/^[-+−]?/u, (start) => (start === "-" ? "−" : start) + prefix);

  function read(input: string) {
    if (text.length === 1 && /^[-+−]$/u.test(text) && input === displayed.slice(0, -1)) {
      return "";
    }

    if (!text || input.includes(prefix)) {
      return input.replace(prefix, "");
    }

    const before = sharedLength(displayed, input, "start");
    const after = sharedLength(displayed.slice(before), input.slice(before), "end");
    const signLength = displayed.indexOf(prefix);
    const keptSign = text.slice(0, Math.min(signLength, before));
    const inserted = input.slice(before, input.length - after);
    const keptDigits = text.slice(Math.max(signLength, text.length - after));

    return keptSign + inserted + keptDigits;
  }

  return { addon: text ? null : unit, displayed, read };
}

export type NumericEntry = {
  kind: "number" | "integer" | "decimals" | "fraction";
  locale?: string;
  places: number | null;
};

export function getNumericEntryRule(entry: NumericEntry) {
  return entry.kind === "decimals" && entry.places === 0 ? "roundToWhole" : entry.kind;
}

const FRACTION = /^(?<numerator>[^/]+)\/(?<denominator>[^/]+)$/u;

function parseFraction({ locale, text }: { locale: string; text: string }): number | null {
  const parts = FRACTION.exec(text.trim())?.groups;

  if (!parts) {
    return null;
  }

  const numerator = parseLocalizedNumber({ locale, text: parts.numerator ?? "" });
  const denominator = parseLocalizedNumber({ locale, text: parts.denominator ?? "" });

  return numerator === null || !denominator ? null : numerator / denominator;
}

export function parseEntryAnswer({
  entry,
  locale,
  text,
}: {
  entry: NumericEntry | null;
  locale: string;
  text: string;
}): number | null {
  if (entry?.kind === "fraction" && text.includes("/")) {
    return parseFraction({ locale, text });
  }

  const value = parseLocalizedNumber({ locale, text });

  if (entry?.kind === "integer" && value !== null && !Number.isInteger(value)) {
    return null;
  }

  return value;
}
