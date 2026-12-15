import { readCatalogs } from "./catalogs.ts";
import { occurrencesOf } from "./groups.ts";
import { withCatalogLock } from "./lock.ts";
import { spacingChanges } from "./spacing.ts";
import { applySpreads } from "./spread.ts";

await withCatalogLock(async () => {
  const changes = occurrencesOf(await readCatalogs()).flatMap((occurrence) =>
    spacingChanges(occurrence).map((change) => ({ ...change, occurrence })),
  );

  if (changes.length > 0) {
    await applySpreads(changes);
  }

  process.stdout.write(`Updated spacing in ${changes.length} translations\n`);
});
