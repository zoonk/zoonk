import { TARGET_LOCALES, catalogFiles } from "../translations/catalogs.ts";
import { type Catalog, WEB_PACKAGES } from "../translations/groups.ts";
import { readNativeEnglish } from "./english.ts";
import { nativeEntries } from "./entries.ts";

/** The native catalog's files for the English in the code now, translated from `before` and the web's catalogs. */
export async function nativeCatalogFiles({ before, now }: { before: Catalog[]; now: Catalog[] }) {
  const web = now.filter(({ packageName }) => WEB_PACKAGES.some((name) => name === packageName));

  return catalogFiles({
    packageName: "native",
    ...nativeEntries({ before, english: await readNativeEnglish(), locales: TARGET_LOCALES, web }),
  });
}
