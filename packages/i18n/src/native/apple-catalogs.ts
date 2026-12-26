import { globSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NATIVE_APPS, type NativeApp, readCatalogName, toCatalogName } from "./native-apps.ts";

const APPLE_ROOT = fileURLToPath(new URL("../../../../apps/apple/", import.meta.url));

const FOLDERS = { learners: "Zoonk", schools: "ZoonkSchool" } as const satisfies Record<
  NativeApp,
  string
>;

const catalogsOf = (app: NativeApp) => resolve(APPLE_ROOT, FOLDERS[app], "Resources/Localization");

export function appleCatalogNames() {
  return NATIVE_APPS.flatMap((app) =>
    globSync("*.xcstrings", { cwd: catalogsOf(app) })
      .toSorted()
      .map((file) => toCatalogName({ app, file })),
  );
}

export function appleEnglishPath(catalog: string) {
  const { app, file } = readCatalogName(catalog);
  return resolve(catalogsOf(app), file);
}
