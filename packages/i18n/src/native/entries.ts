import { createHash } from "node:crypto";
import { type Message } from "../translations/catalogs.ts";
import {
  type Catalog,
  type Group,
  type Occurrence,
  groupsOf,
  hasTranslation,
  identityOf,
  isStored,
  isWeb,
  wordingOf,
} from "../translations/groups.ts";
import { type Shape, shapeOf } from "../translations/messages.ts";
import { rewrite } from "../translations/rewrite.ts";
import { type NativeCatalog } from "./english.ts";
import { translationFor } from "./translate.ts";

const ID_LENGTH = 6;

/** The same string keeps its id whichever app, table or resource shows it. */
function idOf(identity: string) {
  return createHash("sha256").update(identity).digest("base64url").slice(0, ID_LENGTH);
}

/** The English as the web would write it: arguments by position and `#` for a plural's count. */
function storedEnglish({ message, shape }: Occurrence) {
  const selectors = shape.selectors.map((_, index) =>
    index === 0 ? "count" : `count${index + 1}`,
  );

  const to: Shape = {
    ...shape,
    counts: [],
    names: shape.names.map((_, index) => `arg${index + 1}`),
    numbers: new Set(),
    selectors,
  };

  return rewrite({ from: shape, to, translation: message.english }) ?? message.english;
}

function commentLines(copies: Occurrence[]) {
  const lines = copies.flatMap((copy) => copy.message.comment.split("\n"));
  return [...new Set(lines.map((line) => line.trim()).filter(Boolean))];
}

/**
 * Whether the web already holds everything the native entry does. One whose wording differs stays, so the check
 * reports the two wordings instead of an app's sentence changing on its own.
 */
function isOnWeb({ donors, group }: { donors: Occurrence[]; group: Group }) {
  const web = group.occurrences.filter((copy) => isWeb(copy));
  const entry = donors.find((copy) => !isWeb(copy));

  return (
    web.length > 0 &&
    (entry?.catalog.locales ?? [])
      .filter((locale) => entry && hasTranslation(entry, locale))
      .every((locale) =>
        web.some(
          (copy) =>
            hasTranslation(copy, locale) &&
            entry &&
            wordingOf({ locale, occurrence: copy }) === wordingOf({ locale, occurrence: entry }),
        ),
      )
  );
}

/**
 * The native catalog for the English the web and the apps show now: every string an app shows and the web doesn't.
 * Its translations come from `before`, the catalogs as they were before the web's English was extracted, so a string
 * the web just dropped keeps its wording.
 */
export function nativeEntries({
  before,
  english,
  locales,
  web,
}: {
  before: Catalog[];
  english: NativeCatalog[];
  locales: readonly string[];
  web: Catalog[];
}) {
  const donorsByIdentity = Map.groupBy(
    groupsOf(before).flatMap((group) => group.occurrences),
    (copy) => identityOf(copy),
  );

  const messages: Message[] = [];
  const translations = new Map(locales.map((locale) => [locale, new Map<string, string>()]));

  for (const group of groupsOf<Catalog>([...web, ...english])) {
    const shown = group.occurrences.filter((copy) => !isStored(copy));
    const [first] = shown;
    const donors = first ? (donorsByIdentity.get(identityOf(first)) ?? []) : [];

    if (first && !isOnWeb({ donors, group })) {
      const text = storedEnglish(first);
      const id = idOf(identityOf(first));
      const to = { english: text, shape: shapeOf({ english: text }) ?? first.shape };
      const copies = [...donors, ...group.occurrences];
      messages.push({ description: commentLines(shown), id, message: text, references: [] });

      for (const locale of locales) {
        const translation = translationFor({ copies, locale, storesExact: true, to });

        if (translation !== undefined) {
          translations.get(locale)?.set(id, translation);
        }
      }
    }
  }

  if (new Set(messages.map(({ id }) => id)).size < messages.length) {
    throw new Error("Two native strings share an id. Make ids longer (ID_LENGTH).");
  }

  return {
    messages: messages.toSorted((one, other) => (one.id < other.id ? -1 : 1)),
    translations,
  };
}
