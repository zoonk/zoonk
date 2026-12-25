import { globSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";
import { NATIVE_APPS, type NativeApp, readCatalogName, toCatalogName } from "./native-apps.ts";

const ANDROID_ROOT = fileURLToPath(new URL("../../../../apps/android/", import.meta.url));

const MODULES = {
  learners: "core/resources",
  schools: "schools/resources",
} as const satisfies Record<NativeApp, string>;

const valuesOf = (app: NativeApp) => `${MODULES[app]}/src/main/res/values`;

export function androidCatalogNames() {
  return NATIVE_APPS.flatMap((app) =>
    globSync(`${valuesOf(app)}/strings*.xml`, { cwd: ANDROID_ROOT })
      .map((file) => basename(file, ".xml"))
      .toSorted()
      .map((file) => toCatalogName({ app, file })),
  );
}

export function androidEnglishPath(catalog: string) {
  const { app, file } = readCatalogName(catalog);
  return resolve(ANDROID_ROOT, valuesOf(app), `${file}.xml`);
}

/** Copy a learner would read untranslated, because it's in a resource file the build doesn't translate. */
export function untranslatedResources() {
  const translated = new Set(androidCatalogNames().map((catalog) => androidEnglishPath(catalog)));

  return globSync(["*/src/**/res/values*/*.xml", "*/*/src/**/res/values*/*.xml"], {
    cwd: ANDROID_ROOT,
    exclude: (path) => path === "node_modules",
  }).filter(
    (file) =>
      !translated.has(resolve(ANDROID_ROOT, file)) &&
      createAndroidXmlCodec().decode(readFileSync(resolve(ANDROID_ROOT, file), "utf8")).length > 0,
  );
}
