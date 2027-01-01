import { tmpdir } from "node:os";
import { join } from "node:path";

export function getOpenedFilesPath(id: string): string {
  return join(tmpdir(), `zoonk-opened-files-${id}`);
}
