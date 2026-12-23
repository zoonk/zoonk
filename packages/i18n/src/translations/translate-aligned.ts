#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { type ReadCatalog, packageAt, readCatalogs } from "./catalogs.ts";
import { extractCatalogs } from "./extract.ts";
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
import { applySpreads, fillsOf, spreadFrom } from "./spread.ts";

/** Each copy's translations before Eloqnt runs. */
type Snapshot = Map<string, Partial<Record<string, string>>>;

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

type Run = { snapshot: Snapshot; retranslated: Set<string>; locales?: Set<string> };

/** What Eloqnt wrote in this run, including a requested retranslation that came back word for word. */
function isFresh({
  occurrence,
  locale,
  run,
}: {
  occurrence: Occurrence;
  locale: string;
  run: Run;
}) {
  const before = run.snapshot.get(addressOf(occurrence));

  const isRequested =
    run.retranslated.has(occurrence.message.id) && (run.locales?.has(locale) ?? true);

  const isChanged = occurrence.message.translations[locale] !== before?.[locale];
  return hasTranslation(occurrence, locale) && (isChanged || isRequested);
}

type Conflict = { group: Group; locale: string; fresh: Occurrence[] };

/** What Eloqnt just wrote is the newest wording of its string, so it replaces every other copy's. */
function spreadsOfFresh({ group, run }: { group: Group<ReadCatalog>; run: Run }) {
  const locales = group.occurrences[0]?.catalog.locales ?? [];

  return locales.map((locale) => {
    const fresh = group.occurrences.filter(
      (occurrence) =>
        run.snapshot.has(addressOf(occurrence)) && isFresh({ locale, occurrence, run }),
    );

    const wordings = new Set(fresh.map((occurrence) => wordingOf({ locale, occurrence })));

    const [from] = fresh;

    if (!from) {
      return { spreads: [] };
    }

    if (wordings.size > 1) {
      return { conflict: { fresh, group, locale } satisfies Conflict, spreads: [] };
    }

    return { spreads: spreadFrom({ from, group, locales: [locale], skipUncopyable: true }) };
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

const { values: requested } = parseArgs({
  allowPositionals: true,
  args: translateArguments,
  options: { id: { multiple: true, type: "string" }, locale: { multiple: true, type: "string" } },
  strict: false,
});

/** Eloqnt takes comma-separated `--id` and `--locale` lists. */
function listOf(value: unknown) {
  const items = Array.isArray(value) ? value : [];
  return items.flatMap((item) => (typeof item === "string" ? item.split(",") : []));
}

const isHelp = translateArguments.includes("--help") || translateArguments.includes("-h");

if (isHelp) {
  execFileSync("eloqnt", ["translate", ...translateArguments], { stdio: "inherit" });
} else {
  await withCatalogLock(async () => {
    await extractCatalogs();

    const filled = groupsOf(await readCatalogs()).flatMap((group) => fillsOf(group));
    await applySpreads(filled);

    const locales = listOf(requested.locale);

    const run: Run = {
      locales: locales.length > 0 ? new Set(locales) : undefined,
      retranslated: new Set(listOf(requested.id)),
      snapshot: snapshotOf({ catalogs: await readCatalogs(), packageName }),
    };

    execFileSync("eloqnt", ["translate", ...translateArguments], { stdio: "inherit" });

    const results = groupsOf(await readCatalogs()).flatMap((group) =>
      spreadsOfFresh({ group, run }),
    );

    const spreads = results.flatMap((result) => result.spreads);
    await applySpreads(spreads);

    const conflicts = results.flatMap((result) => (result.conflict ? [result.conflict] : []));
    const copied = filled.length + spreads.length;
    process.stdout.write(`Copied ${copied} translations to other places\n`);

    if (conflicts.length > 0) {
      reportConflicts(conflicts);
      process.exitCode = 1;
    }
  });
}
