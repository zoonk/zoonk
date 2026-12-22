import { globSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";

const ANDROID_ROOT = fileURLToPath(new URL("../../../../apps/android/", import.meta.url));

const ENGLISH = "core/resources/src/main/res/values";

export function androidCatalogNames(root = ANDROID_ROOT) {
  return globSync(`${ENGLISH}/strings*.xml`, { cwd: root })
    .map((file) => basename(file, ".xml"))
    .toSorted();
}

export function androidEnglishPath({
  catalog,
  root = ANDROID_ROOT,
}: {
  catalog: string;
  root?: string;
}) {
  return resolve(root, ENGLISH, `${catalog}.xml`);
}

/** Copy a learner would read untranslated, because it's in a resource file the build doesn't translate. */
export function untranslatedResources(root = ANDROID_ROOT) {
  const translated = new Set(
    androidCatalogNames(root).map((catalog) => `${ENGLISH}/${catalog}.xml`),
  );

  return globSync(["*/src/**/res/values*/*.xml", "*/*/src/**/res/values*/*.xml"], {
    cwd: root,
    exclude: (path) => path === "node_modules",
  }).filter(
    (file) =>
      !translated.has(file) &&
      createAndroidXmlCodec().decode(readFileSync(resolve(root, file), "utf8")).length > 0,
  );
}
