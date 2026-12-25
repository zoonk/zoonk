import { createHash } from "node:crypto";
import bases from "./sandbox-bases.json" with { type: "json" };

export function sandboxManifest(sha: string) {
  return createHash("sha256")
    .update(JSON.stringify({ names: bases, sha }))
    .digest("hex");
}
