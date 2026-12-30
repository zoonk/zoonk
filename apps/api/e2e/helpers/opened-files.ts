import { tmpdir } from "node:os";
import { join } from "node:path";

/** Where the built API leaves what it read from a test's files. */
export function getOpenedFilesPath(id: string): string {
  return join(tmpdir(), `zoonk-opened-files-${id}`);
}
