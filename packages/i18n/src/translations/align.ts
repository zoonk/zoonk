#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readCatalogs } from "./catalogs.ts";
import { addressOf, groupsOf } from "./groups.ts";
import { withCatalogLock } from "./lock.ts";
import { applySpreads, spreadBranches, spreadFrom } from "./spread.ts";

const { values } = parseArgs({
  options: { from: { type: "string" }, locale: { multiple: true, type: "string" } },
});

if (!values.from) {
  throw new Error(
    'Name the copy whose wording to keep, as the check prints it: pnpm i18n:align --from "player/FazwRl" [--locale es]',
  );
}

const from = values.from;

await withCatalogLock(async () => {
  const groups = groupsOf(await readCatalogs());

  const match = groups
    .map((group) => ({
      group,
      occurrence: group.occurrences.find((occurrence) => addressOf(occurrence) === from),
    }))
    .find((candidate) => candidate.occurrence);

  if (!match?.occurrence) {
    throw new Error(`No catalog has "${from}". Copy the address from the check's output.`);
  }

  const locales = values.locale ?? match.occurrence.catalog.locales;
  const spreads = spreadFrom({ from: match.occurrence, group: match.group, locales });

  await applySpreads(spreads);

  const key = match.occurrence.shape.key;

  const branches = await spreadBranches(
    (copy, locale) => copy.web.shape.key === key && locales.includes(locale),
  );

  process.stdout.write(
    `Copied ${from}'s wording to ${spreads.length + branches} other translations\n`,
  );
});
