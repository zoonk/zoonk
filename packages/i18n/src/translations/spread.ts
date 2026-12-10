import { type BranchCopy, branchCopiesOf, branchSpreads } from "./branches.ts";
import {
  type CatalogWrite,
  type ReadCatalog,
  readCatalogs,
  writeCatalogFiles,
} from "./catalogs.ts";
import {
  type Group,
  type Occurrence,
  addressOf,
  groupsOf,
  hasTranslation,
  isWeb,
  wordingOf,
} from "./groups.ts";
import { rewrite } from "./rewrite.ts";

export type Spread = { occurrence: Occurrence<ReadCatalog>; locale: string; translation: string };

/**
 * Copies `from`'s wording in each of `locales` to every other copy of its string that reads differently. A copy it
 * can't write (a web tag around words, which a native wording never had) stops an explicit copy with an error, and is
 * skipped by an automatic one with `skipUncopyable`, so that copy's own package translates it.
 */
export function spreadFrom({
  group,
  from,
  locales,
  skipUncopyable = false,
}: {
  group: Group<ReadCatalog>;
  from: Occurrence<ReadCatalog>;
  locales: readonly string[];
  skipUncopyable?: boolean;
}): Spread[] {
  return locales.flatMap((locale) => {
    if (!hasTranslation(from, locale)) {
      return [];
    }

    return group.occurrences.flatMap((occurrence): Spread[] => {
      const keepAddedExact = isWeb(from) && isWeb(occurrence);

      const isSame =
        hasTranslation(occurrence, locale) &&
        wordingOf({ keepAddedExact, locale, occurrence }) ===
          wordingOf({ keepAddedExact, locale, occurrence: from });

      if (occurrence === from || isSame) {
        return [];
      }

      const translation = rewrite({
        from: from.shape,
        locale,
        storesExact: isWeb(occurrence),
        to: occurrence.shape,
        translation: from.message.translations[locale] ?? "",
      });

      if (translation === undefined && skipUncopyable) {
        return [];
      }

      if (translation === undefined) {
        throw new Error(
          `Can't copy ${addressOf(from)}'s ${locale} wording to ${addressOf(occurrence)}: their arguments don't match, or it has tags around words. Copy from a web copy instead.`,
        );
      }

      return [{ locale, occurrence, translation }];
    });
  });
}

function writesOf(spreads: Spread[]) {
  return Map.groupBy(spreads, (spread) => spread.occurrence.catalog);
}

/**
 * Writes the spreads through each catalog's own codec, then reads every catalog again and fails unless each copy now
 * reads as intended, since a codec can drop a translation it can't store.
 */
export async function applySpreads(spreads: Spread[]) {
  const files = [...writesOf(spreads)].flatMap(([catalog, entries]) =>
    catalog.encode(
      entries.map(({ occurrence, locale, translation }): CatalogWrite => ({
        id: occurrence.message.id,
        locale,
        translation,
      })),
    ),
  );

  await writeCatalogFiles(files);

  const groups = groupsOf(await readCatalogs());

  const written = new Map(
    groups.flatMap((group) =>
      group.occurrences.map((occurrence) => [addressOf(occurrence), occurrence] as const),
    ),
  );

  const failures = spreads.filter((spread) => !reads({ spread, written }));

  if (failures.length > 0) {
    const lines = failures.map(
      ({ occurrence, locale }) => `  ${addressOf(occurrence)} · ${locale}`,
    );

    throw new Error(`These copies didn't keep the wording written to them:\n${lines.join("\n")}`);
  }
}

function reads({
  spread: { occurrence, locale, translation },
  written,
}: {
  spread: Spread;
  written: Map<string, Occurrence>;
}) {
  const after = written.get(addressOf(occurrence));

  const expected = {
    ...occurrence,
    message: {
      ...occurrence.message,
      translations: { ...occurrence.message.translations, [locale]: translation },
    },
  };

  return (
    after !== undefined &&
    hasTranslation(after, locale) &&
    wordingOf({ locale, occurrence: after }) === wordingOf({ locale, occurrence: expected })
  );
}

/** Reads the catalogs again and copies each web plural's branch into the native strings that stand for it. */
export async function spreadBranches(
  isWanted: (copy: BranchCopy<Occurrence<ReadCatalog>>, locale: string) => boolean,
) {
  const occurrences = groupsOf(await readCatalogs()).flatMap((group) => group.occurrences);
  const spreads = branchSpreads({ copies: branchCopiesOf(occurrences), isWanted });
  await applySpreads(spreads);
  return spreads.length;
}

export function needsFill({ occurrence, locale }: { occurrence: Occurrence; locale: string }) {
  return !hasTranslation(occurrence, locale) && !occurrence.message.retranslate?.includes(locale);
}

/** A missing or stale copy takes its string's wording when every translated copy already reads the same. */
export function fillsOf(group: Group<ReadCatalog>): Spread[] {
  const locales = group.occurrences[0]?.catalog.locales ?? [];

  return locales.flatMap((locale) => {
    const translated = group.occurrences.filter((occurrence) => hasTranslation(occurrence, locale));
    const wordings = new Set(translated.map((occurrence) => wordingOf({ locale, occurrence })));
    const from = translated.find((occurrence) => isWeb(occurrence)) ?? translated[0];

    if (!from || wordings.size !== 1) {
      return [];
    }

    return spreadFrom({ from, group, locales: [locale], skipUncopyable: true }).filter((spread) =>
      needsFill({ locale, occurrence: spread.occurrence }),
    );
  });
}
