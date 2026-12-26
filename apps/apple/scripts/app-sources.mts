import { globSync, readFileSync } from "node:fs";
import path from "node:path";

const appleDirectory = path.resolve(import.meta.dirname, "..");

/** The code both apps compile, then each app's own. */
export const SOURCE_FOLDERS = ["ZoonkShared", "Zoonk", "ZoonkSchool"];

/** Every app's Swift, each file named from its folder, so it keeps its name when it moves to the shared one. */
export function appSources(pattern = "**/*.swift") {
  return SOURCE_FOLDERS.flatMap((folder) =>
    globSync(pattern, { cwd: path.join(appleDirectory, folder) }).map((file) => ({
      file,
      source: readFileSync(path.join(appleDirectory, folder, file), "utf8"),
    })),
  );
}
