import "server-only";
import { createHash } from "node:crypto";

export function digestFile(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("base64url");
}
