import { TYPE } from "@formatjs/icu-messageformat-parser";
import { SPACED_MARK_GAP } from "@zoonk/utils/spaced-marks";
import { type Edit, applyEdits } from "./edits.ts";
import { tryParse, walk } from "./elements.ts";
import { type Occurrence } from "./groups.ts";

const POLISH = /(?<=^|[\s([„“«>{*"])[awziou] +(?=[^\s}])/giu;
const PERCENT = /(?<=(?<![\p{L}\p{N}_])\d+|[}#]) *(?=%%|%(?![\w$@+#-]|\.\d))/gu;
const GAPS: Record<string, RegExp[]> = { fr: [PERCENT, SPACED_MARK_GAP], pl: [POLISH] };
const CODE = /`[^`]*`|<code>[\s\S]*?<\/code>/gu;

export function spaced({ text, locale }: { text: string; locale: string }) {
  const matches = (GAPS[locale] ?? [PERCENT]).flatMap((gap) => [...text.matchAll(gap)]);

  if (matches.length === 0) {
    return text;
  }

  const elements = tryParse({ ignoreTag: false, message: text });

  if (!elements) {
    return text;
  }

  const code = [...text.matchAll(CODE)];
  const edits: Edit[] = [];

  walk(elements, (element) => {
    if (element.type !== TYPE.literal || !element.location) {
      return;
    }

    const { start, end } = element.location;

    const literalMatches = matches.filter(
      ({ index }) =>
        index >= start.offset &&
        index < end.offset &&
        !code.some((span) => index >= span.index && index < span.index + span[0].length),
    );

    for (const match of literalMatches) {
      edits.push({
        end: match.index + match[0].length,
        start: match.index + (locale === "pl" ? 1 : 0),
        text: "\u00A0",
      });
    }
  });

  return applyEdits({ edits, text });
}

export function spacingChanges(occurrence: Occurrence) {
  return ["de", "fr", "pl"].flatMap((locale) => {
    const text = occurrence.message.translations[locale];

    if (!text) {
      return [];
    }

    const translation = spaced({ locale, text });
    return translation === text ? [] : [{ locale, translation }];
  });
}
