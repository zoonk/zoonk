import { globSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";

const ANDROID_ROOT = fileURLToPath(new URL("../../../../apps/android/", import.meta.url));

/** Each app's strings are in a module of their own, so neither ships the other's. */
const MODULES = { learners: "core/resources", schools: "schools/resources" } as const;

export type AndroidApp = keyof typeof MODULES;

export const ANDROID_APPS = ["learners", "schools"] as const satisfies readonly AndroidApp[];

const valuesOf = (app: AndroidApp) => `${MODULES[app]}/src/main/res/values`;

/** A catalog's file and whose it is: `strings_today`, or `schools/strings_today` for the schools' app. */
function readCatalogName(catalog: string): { app: AndroidApp; file: string } {
  return catalog.startsWith("schools/")
    ? { app: "schools", file: basename(catalog) }
    : { app: "learners", file: catalog };
}

export function androidCatalogNames(root = ANDROID_ROOT) {
  return ANDROID_APPS.flatMap((app) =>
    globSync(`${valuesOf(app)}/strings*.xml`, { cwd: root })
      .map((file) => basename(file, ".xml"))
      .toSorted()
      .map((name) => (app === "learners" ? name : `${app}/${name}`)),
  );
}

/** Whether the app draws this catalog's strings from its own module. */
export function isAndroidCatalogOf(catalog: string, app: AndroidApp) {
  return readCatalogName(catalog).app === app;
}

export function androidCatalogFile(catalog: string) {
  return readCatalogName(catalog).file;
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
