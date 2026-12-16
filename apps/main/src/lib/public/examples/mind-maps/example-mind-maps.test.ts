import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import pictures from "./pictures.json";

const PUBLIC = join(import.meta.dirname, "../../../../../public");
const VERSION_LENGTH = 8;

type Picture = { url: string; version: string } | null;

function hashFile(url: string): string {
  return createHash("sha256")
    .update(readFileSync(join(PUBLIC, url)))
    .digest("hex")
    .slice(0, VERSION_LENGTH);
}

describe("example mind maps", () => {
  it("versions every picture by its file's content, so a redrawn file isn't served from the image cache", () => {
    const outdated = Object.entries<Record<string, Picture>>(pictures).flatMap(([locale, maps]) =>
      Object.entries(maps).flatMap(([id, picture]) =>
        picture && hashFile(picture.url) !== picture.version ? [`${locale} ${id}`] : [],
      ),
    );

    expect(outdated).toStrictEqual([]);
  });
});
