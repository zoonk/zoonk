import { readFile } from "node:fs/promises";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { nativeCatalogFiles } from "../native/native-catalog.ts";
import {
  TARGET_LOCALES,
  catalogPath,
  extractWebEnglish,
  readCatalogs,
  writeCatalogFiles,
} from "./catalogs.ts";
import { WEB_PACKAGES } from "./groups.ts";

function readWebFiles() {
  const paths = WEB_PACKAGES.flatMap((packageName) =>
    [DEFAULT_LOCALE, ...TARGET_LOCALES].map((locale) => catalogPath(packageName, locale)),
  );

  return Promise.all(paths.map(async (path) => ({ content: await readFile(path, "utf8"), path })));
}

/**
 * Brings every catalog's English up to date with the code. Extraction drops a web string's translations with its
 * English, so all of it is one step: a string an app still shows moves to the native catalog, and when one can't,
 * the web's files go back to what they were.
 */
export async function extractCatalogs() {
  const [before, files] = await Promise.all([readCatalogs(), readWebFiles()]);

  try {
    await extractWebEnglish();
    await writeCatalogFiles(await nativeCatalogFiles({ before, now: await readCatalogs() }));
  } catch (error) {
    await writeCatalogFiles(files);
    throw error;
  }
}
