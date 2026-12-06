#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { type ReadCatalog, packageAt, readCatalogs } from "./catalogs.ts";
import {
  type Group,
  type Occurrence,
  type PackageName,
  addressOf,
  groupsOf,
  hasTranslation,
  wordingOf,
} from "./groups.ts";
import { withCatalogLock } from "./lock.ts";
import { type Spread, applySpreads, spreadBranches, spreadFrom } from "./spread.ts";

type Snapshot = Map<string, Partial<Record<string, string>>>;

function needsFill({ occurrence, locale }: { occurrence: Occurrence; locale: string }) {
  return !hasTranslation(occurrence, locale) && !occurrence.message.retranslate?.includes(locale);
}

/** A missing or stale copy takes its string's wording when every translated copy already reads the same. */
function fills(group: Group<ReadCatalog>): Spread[] {
  const locales = group.occurrences[0]?.catalog.locales ?? [];

  return locales.flatMap((locale) => {
    const translated = group.occurrences.filter((occurrence) => hasTranslation(occurrence, locale));
    const wordings = new Set(translated.map((occurrence) => wordingOf({ locale, occurrence })));
    const [from] = translated;

    if (!from || wordings.size !== 1) {
      return [];
    }

    return spreadFrom({ from, group, locales: [locale] }).filter((spread) =>
      needsFill({ locale, occurrence: spread.occurrence }),
    );
  });
}

function snapshotOf({
  catalogs,
  packageName,
}: {
  catalogs: ReadCatalog[];
  packageName: PackageName;
}) {
  return new Map(
    groupsOf(catalogs)
      .flatMap((group) => group.occurrences)
      .filter((occurrence) => occurrence.catalog.packageName === packageName)
      .map((occurrence) => [addressOf(occurrence), { ...occurrence.message.translations }]),
  );
}

function isFresh({
  occurrence,
  locale,
  snapshot,
}: {
  occurrence: Occurrence;
  locale: string;
  snapshot: Snapshot;
}) {
  const before = snapshot.get(addressOf(occurrence))?.[locale];
  return hasTranslation(occurrence, locale) && occurrence.message.translations[locale] !== before;
}

type Conflict = { group: Group; locale: string; fresh: Occurrence[] };

/** What Eloqnt just wrote is the newest wording of its string, so it replaces every other copy's. */
function spreadsOfFresh({ group, snapshot }: { group: Group<ReadCatalog>; snapshot: Snapshot }) {
  const locales = group.occurrences[0]?.catalog.locales ?? [];

  return locales.map((locale) => {
    const fresh = group.occurrences.filter(
      (occurrence) =>
        snapshot.has(addressOf(occurrence)) && isFresh({ locale, occurrence, snapshot }),
    );

    const wordings = new Set(fresh.map((occurrence) => wordingOf({ locale, occurrence })));
    const [from] = fresh;

    if (!from) {
      return { spreads: [] };
    }

    if (wordings.size > 1) {
      return { conflict: { fresh, group, locale } satisfies Conflict, spreads: [] };
    }

    return {
      spreads: spreadFrom({ from, group, locales: [locale] }),
      touched: [`${from.shape.key}\u{0}${locale}`],
    };
  });
}

function reportConflicts(conflicts: Conflict[]) {
  const lines = conflicts.flatMap(({ group, locale, fresh }) => [
    `"${group.english}" · ${locale}`,
    ...fresh.map(
      (occurrence) =>
        `  ${occurrence.message.translations[locale] ?? ""}    pnpm i18n:align --from "${addressOf(occurrence)}" --locale ${locale}`,
    ),
  ]);

  process.stderr.write(
    `This run translated one string twice in different words, so neither was copied to its other places. Keep one:\n${lines.join("\n")}\n`,
  );
}

const packageName = packageAt(process.cwd());
const translateArguments = process.argv.slice(2);
const isHelp = translateArguments.includes("--help") || translateArguments.includes("-h");

if (isHelp) {
  execFileSync("eloqnt", ["translate", ...translateArguments], { stdio: "inherit" });
} else {
  await withCatalogLock(async () => {
    const filled = groupsOf(await readCatalogs()).flatMap((group) => fills(group));
    await applySpreads(filled);

    const filledBranches = await spreadBranches((copy, locale) =>
      needsFill({ locale, occurrence: copy.native }),
    );

    const snapshot = snapshotOf({ catalogs: await readCatalogs(), packageName });
    execFileSync("eloqnt", ["translate", ...translateArguments], { stdio: "inherit" });

    const results = groupsOf(await readCatalogs()).flatMap((group) =>
      spreadsOfFresh({ group, snapshot }),
    );

    const spreads = results.flatMap((result) => result.spreads);
    await applySpreads(spreads);

    const touched = new Set(results.flatMap((result) => result.touched ?? []));

    const branches = await spreadBranches(
      (copy, locale) =>
        touched.has(`${copy.web.shape.key}\u{0}${locale}`) ||
        needsFill({ locale, occurrence: copy.native }),
    );

    const conflicts = results.flatMap((result) => (result.conflict ? [result.conflict] : []));
    const copied = filled.length + filledBranches + spreads.length + branches;
    process.stdout.write(`Copied ${copied} translations to other places\n`);

    if (conflicts.length > 0) {
      reportConflicts(conflicts);
      process.exitCode = 1;
    }
  });
}
