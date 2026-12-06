import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { withCatalogLock } from "../../../../packages/i18n/src/translations/lock.ts";
import { ANDROID_ROOT } from "./catalogs.mts";
import { synchronizeCatalogs } from "./synchronize-catalogs.mts";

execFileSync(process.execPath, [fileURLToPath(new URL("check-catalogs.mts", import.meta.url))], {
  stdio: "inherit",
});

const translationArguments = process.argv.slice(2);
const isHelp = translationArguments.includes("--help") || translationArguments.includes("-h");

// The final synchronization rewrites catalogs too, so it runs under the same lock as the translation.
await withCatalogLock(async () => {
  execFileSync("translate-aligned", translationArguments, { cwd: ANDROID_ROOT, stdio: "inherit" });

  if (!isHelp) {
    await synchronizeCatalogs({ locales: SUPPORTED_LOCALES, root: ANDROID_ROOT });
  }
});

if (!isHelp) {
  execFileSync("eloqnt", ["lint", "--strict"], { cwd: ANDROID_ROOT, stdio: "inherit" });
}
