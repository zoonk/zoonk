import { type Occurrence, hasTranslation, isStored } from "../translations/groups.ts";
import { type Shape, shapeOf } from "../translations/messages.ts";
import { rewrite } from "../translations/rewrite.ts";

/** Text without arguments that isn't ICU, such as a quote before a brace, reads the same everywhere. */
function isPlain(english: string) {
  return shapeOf({ english }) === undefined;
}

/** A stored translation in `locale`, written for `to`, whose English is the same string. */
export function translationFor({
  copies,
  locale,
  storesExact,
  to,
}: {
  copies: Occurrence[];
  locale: string;
  storesExact: boolean;
  to: { english: string; shape: Shape };
}) {
  const from = copies.find((copy) => isStored(copy) && hasTranslation(copy, locale));
  const translation = from?.message.translations[locale];

  if (!from || translation === undefined) {
    return;
  }

  const written = isPlain(to.english)
    ? translation
    : rewrite({ from: from.shape, locale, storesExact, to: to.shape, translation });

  if (written === undefined) {
    throw new Error(`Can't write the ${locale} translation of "${to.english}": ${translation}`);
  }

  return written;
}
