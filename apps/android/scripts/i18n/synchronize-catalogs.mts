import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { ANDROID_ROOT, catalogFile, catalogNames } from "./catalogs.mts";
import { addFingerprints, readFingerprints, stripFingerprints } from "./fingerprints.mts";
import { createTrackedAndroidXmlCodec } from "./tracked-android-xml.mts";

async function readTarget(file: string) {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return;
    }

    throw error;
  }
}

/** A stale translation keeps its old fingerprint, so pruning never makes it look current. */
function keepStale({
  encoded,
  previous,
  stale,
}: {
  encoded: string;
  previous: string;
  stale: string[];
}) {
  const before = readFingerprints(previous);
  const staleIds = new Set(stale);

  const fingerprints = Object.fromEntries(
    Object.entries(readFingerprints(encoded))
      .map(([id, value]) => [id, staleIds.has(id) ? before[id] : value])
      .filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

  return addFingerprints({ fingerprints, xml: stripFingerprints(encoded) });
}

/**
 * Eloqnt only writes files that received translations, so source-only deletions need an offline prune.
 * It removes what the English no longer has and leaves missing or stale translations for `i18n` and
 * Eloqnt's lint to report.
 */
export async function synchronizeCatalogs({
  root,
  locales,
  check = false,
}: {
  root: string;
  locales: readonly string[];
  check?: boolean;
}) {
  const targets = locales.filter((locale) => locale !== DEFAULT_LOCALE);

  async function prepareCatalog(catalog: string) {
    const sourceFile = resolve(root, catalogFile({ catalog, locale: DEFAULT_LOCALE }));
    const sourceXml = await readFile(sourceFile, "utf8");
    const sourceMessages = createAndroidXmlCodec().decode(sourceXml);
    const sources = new Map(sourceMessages.map((message) => [message.id, message]));

    async function prepare(locale: string) {
      const file = resolve(root, catalogFile({ catalog, locale }));
      const previous = await readTarget(file);

      if (previous === undefined) {
        return;
      }

      const codec = createTrackedAndroidXmlCodec({
        readSources: () => [sourceXml],
        sourceLocale: DEFAULT_LOCALE,
      });

      const stale = codec
        .decode(previous, { locale, sourceLocale: DEFAULT_LOCALE })
        .filter((message) => !message.message.trim())
        .map((message) => message.id);

      const retained = createAndroidXmlCodec()
        .decode(stripFingerprints(previous))
        .filter((message) => sources.has(message.id));

      const encoded = codec.encode(retained, { locale, sourceMessagesById: sources });
      const xml = keepStale({ encoded, previous, stale });
      return { file, previous, xml };
    }

    return Promise.all(targets.map((locale) => prepare(locale)));
  }

  const prepared = await Promise.all(catalogNames(root).map((catalog) => prepareCatalog(catalog)));

  const changed = prepared
    .flat()
    .filter((catalog) => catalog !== undefined)
    .filter((catalog) => catalog.previous !== catalog.xml);

  if (check && changed.length > 0) {
    throw new Error(
      `Run pnpm --filter android i18n:prune to synchronize:\n${changed.map(({ file }) => file).join("\n")}`,
    );
  }

  await Promise.all(changed.map((catalog) => writeFile(catalog.file, catalog.xml)));
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { check: { type: "boolean" } } });

  await synchronizeCatalogs({
    check: values.check,
    locales: SUPPORTED_LOCALES,
    root: ANDROID_ROOT,
  });
}
