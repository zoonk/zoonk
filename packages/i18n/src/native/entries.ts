import { createHash } from "node:crypto";
import { TYPE } from "@formatjs/icu-messageformat-parser";
import { type Message } from "../translations/catalogs.ts";
import { branchesOf, parseMessage, selectorsOf, walk } from "../translations/elements.ts";
import {
  type Catalog,
  type Group,
  type Kinds,
  type Occurrence,
  groupsOf,
  hasTranslation,
  identityOf,
  isStored,
  isWeb,
  wordingOf,
} from "../translations/groups.ts";
import { type Shape, poundOf, shapeOf } from "../translations/messages.ts";
import { rewrite } from "../translations/rewrite.ts";
import { type NativeCatalog } from "./english.ts";
import { translationFor } from "./translate.ts";

const ID_LENGTH = 6;
const INTEGER_KINDS = new Set(["d", "i", "u"]);

/** A new string's id, the same whichever app, table or resource shows it. A stored string keeps the id it has. */
function idOf(identity: string) {
  return createHash("sha256").update(identity).digest("base64url").slice(0, ID_LENGTH);
}

/**
 * The integer arguments that are their plural's count, by the `#` the web would write. Text can be the count too, or a
 * name ("Ratios comes later in your plan"), so it keeps its place as an argument, which a translator reads right.
 */
function countsOf({ english, kinds }: { english: string; kinds: Kinds }) {
  const counts = new Map<string, string>();

  for (const [index, selector] of selectorsOf(parseMessage(english) ?? []).entries()) {
    const integers = new Set<string>();

    walk(selector.type === TYPE.plural ? branchesOf(selector).flat() : [], (element) => {
      if (element.type === TYPE.argument && INTEGER_KINDS.has(kinds[element.value] ?? "")) {
        integers.add(element.value);
      }
    });

    const [count, ...others] = integers;

    if (count !== undefined && others.length === 0) {
      counts.set(count, poundOf(index));
    }
  }

  return counts;
}

/** The English as the web would write it: arguments by position and `#` for a plural's count. */
function storedEnglish({ message, shape }: Occurrence) {
  const counts = countsOf({ english: message.english, kinds: message.kinds ?? {} });
  const named = shape.names.filter((name) => !counts.has(name));

  const to: Shape = {
    ...shape,
    names: shape.names.map((name) => counts.get(name) ?? `arg${named.indexOf(name) + 1}`),
    numbers: new Set(),
    selectors: shape.selectors.map((_, index) => (index === 0 ? "count" : `count${index + 1}`)),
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
      const id = donors.find((copy) => !isWeb(copy))?.message.id ?? idOf(identityOf(first));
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
