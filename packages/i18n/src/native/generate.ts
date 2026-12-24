import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { TARGET_LOCALES, readCatalogs } from "../translations/catalogs.ts";
import {
  type Catalog,
  type NativePlatform,
  addressOf,
  alikeIn,
  groupsOf,
  isStored,
} from "../translations/groups.ts";
import {
  ANDROID_APPS,
  type AndroidApp,
  androidCatalogFile,
  isAndroidCatalogOf,
} from "./android-catalogs.ts";
import { writeAndroidLocale } from "./android-codec.ts";
import createXcstringsCodec from "./apple-codec.ts";
import { type NativeCatalog, readNativeEnglish } from "./english.ts";
import { translationFor } from "./translate.ts";

type Translations = Map<string, Map<string, string>>;

function androidFiles(catalog: NativeCatalog, translations: Translations) {
  return [...translations].map(([locale, byId]) => ({
    content: writeAndroidLocale({ english: catalog.content, locale, translations: byId }),
    path: `values-${locale}/${androidCatalogFile(catalog.name)}.xml`,
  }));
}

function appleFiles(catalog: NativeCatalog, translations: Translations) {
  const codec = createXcstringsCodec();
  const english = codec.decodeAll(catalog.content)[DEFAULT_LOCALE] ?? [];

  const messages = Object.fromEntries(
    [...translations].map(([locale, byId]) => [
      locale,
      english.flatMap(({ description, id, references }) => {
        const message = byId.get(id);
        return message === undefined ? [] : [{ description, id, message, references }];
      }),
    ]),
  );

  return [
    { content: codec.encodeAll(messages, { sourceLocale: DEFAULT_LOCALE }), path: catalog.name },
  ];
}

/**
 * Every file one app's build reads its translations from, and the strings no catalog translates yet. `app` keeps to one of
 * Android's two, each of which has its strings in a module of its own.
 */
export async function generateTranslations(platform: NativePlatform, app?: AndroidApp) {
  const [stored, everyone] = await Promise.all([readCatalogs(), readNativeEnglish([platform])]);
  const english = app ? everyone.filter(({ name }) => isAndroidCatalogOf(name, app)) : everyone;
  const missing: string[] = [];

  const translations = new Map<Catalog, Translations>(
    english.map((catalog) => [
      catalog,
      new Map(TARGET_LOCALES.map((locale) => [locale, new Map()])),
    ]),
  );

  for (const { occurrences } of groupsOf<Catalog>([...stored, ...english])) {
    for (const shown of occurrences.filter((copy) => !isStored(copy))) {
      const to = { english: shown.message.english, shape: shown.shape };

      for (const locale of TARGET_LOCALES) {
        const alike = alikeIn(occurrences, locale).find((copies) => copies.includes(shown)) ?? [];
        const copies = [...alike, ...occurrences];
        const text = translationFor({ copies, locale, storesExact: false, to });

        if (text === undefined) {
          missing.push(`${addressOf(shown)} · ${locale}`);
        } else {
          translations.get(shown.catalog)?.get(locale)?.set(shown.message.id, text);
        }
      }
    }
  }

  const write = platform === "android" ? androidFiles : appleFiles;

  return {
    files: english.flatMap((catalog) => write(catalog, translations.get(catalog) ?? new Map())),
    languages: TARGET_LOCALES,
    missing,
  };
}

/** A debug build shows a missing translation in English and says so; any other build fails. */
export function reportMissing({ missing, strict }: { missing: string[]; strict: boolean }) {
  if (missing.length === 0) {
    return;
  }

  const message = `${missing.length} translations are missing. Run \`pnpm --filter @zoonk/i18n i18n\`.`;

  if (strict) {
    throw new Error(`${message}\n${missing.join("\n")}`);
  }

  process.stderr.write(`warning: ${message} They show in English until then.\n`);
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      app: { default: "learners", type: "string" },
      strict: { default: false, type: "boolean" },
    },
  });

  const [platform, directory] = positionals;
  const app = ANDROID_APPS.find((one) => one === values.app);

  if ((platform !== "android" && platform !== "apple") || !directory || !app) {
    throw new Error(
      "Usage: node generate.ts <android|apple> <output directory> [--app learners|schools] [--strict]",
    );
  }

  const { files, missing } = await generateTranslations(
    platform,
    platform === "android" ? app : undefined,
  );

  reportMissing({ missing, strict: values.strict });
  rmSync(directory, { force: true, recursive: true });

  for (const { content, path } of files) {
    const file = resolve(directory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}
