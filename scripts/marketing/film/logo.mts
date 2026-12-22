/** The app's own icon as its two shapes, so a film can draw it in its own colors, on a 1024 square. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const icon = readFileSync(join(import.meta.dirname, "../../../apps/main/src/app/icon.svg"), "utf8");

export const [BRAIN = "", BOLT = ""] = [
  ...icon.matchAll(/<path d="(?<path>[^"]+)" fill="#(?:171717|fff)"/gu),
].map(({ groups }) => groups?.path ?? "");
