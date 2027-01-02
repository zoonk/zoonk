import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type IconFiles, toSmallIcon } from "./icon-files";

/**
 * Every app sits two folders below the root. `DRAWING_FILES` brings the files: traced from here, all
 * of core's source would ship with the API.
 */
const PEOPLE_DIR = join(
  /* turbopackIgnore: true */ process.cwd(),
  "../../packages/core/src/library/icons/people",
);

/** Our own picture of somebody, by its name in `LIBRARY_PEOPLE`. */
export async function readPersonFiles(name: string): Promise<IconFiles> {
  const large = await readFile(join(PEOPLE_DIR, `${name.replaceAll(" ", "-")}.webp`));
  return { large, small: await toSmallIcon(large) };
}
