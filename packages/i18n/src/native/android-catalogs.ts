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

export function androidCatalogNames(root = ANDROID_ROOT) {
  return NATIVE_APPS.flatMap((app) =>
    globSync(`${valuesOf(app)}/strings*.xml`, { cwd: root })
      .map((file) => basename(file, ".xml"))
      .toSorted()
      .map((file) => toCatalogName({ app, file })),
  );
}

export function androidEnglishPath({
  catalog,
  root = ANDROID_ROOT,
}: {
  catalog: string;
  root?: string;
}) {
  const { app, file } = readCatalogName(catalog);
  return resolve(root, valuesOf(app), `${file}.xml`);
}

/** Copy a learner would read untranslated, because it's in a resource file the build doesn't translate. */
export function untranslatedResources(root = ANDROID_ROOT) {
  const translated = new Set(
    androidCatalogNames(root).map((catalog) => androidEnglishPath({ catalog, root })),
  );

  return globSync(["*/src/**/res/values*/*.xml", "*/*/src/**/res/values*/*.xml"], {
    cwd: root,
    exclude: (path) => path === "node_modules",
  }).filter(
    (file) =>
      !translated.has(resolve(root, file)) &&
      createAndroidXmlCodec().decode(readFileSync(resolve(root, file), "utf8")).length > 0,
  );
}
