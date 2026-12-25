import { globSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";

const ANDROID_ROOT = fileURLToPath(new URL("../../../../apps/android/", import.meta.url));

const ENGLISH = "core/resources/src/main/res/values";

export function androidCatalogNames() {
  return globSync(`${ENGLISH}/strings*.xml`, { cwd: ANDROID_ROOT })
    .map((file) => basename(file, ".xml"))
    .toSorted();
}

export function androidEnglishPath(catalog: string) {
  return resolve(ANDROID_ROOT, ENGLISH, `${catalog}.xml`);
}

/** Copy a learner would read untranslated, because it's in a resource file the build doesn't translate. */
export function untranslatedResources() {
  const translated = new Set(androidCatalogNames().map((catalog) => `${ENGLISH}/${catalog}.xml`));

  return globSync(["*/src/**/res/values*/*.xml", "*/*/src/**/res/values*/*.xml"], {
    cwd: ANDROID_ROOT,
    exclude: (path) => path === "node_modules",
  }).filter(
    (file) =>
      !translated.has(file) &&
      createAndroidXmlCodec().decode(readFileSync(resolve(ANDROID_ROOT, file), "utf8")).length > 0,
  );
}
