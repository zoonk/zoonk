import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import pictures from "./pictures.json";

const PUBLIC = join(import.meta.dirname, "../../../../../public");

describe("example mind maps", () => {
  it("versions every picture by its file's content, so a redrawn file isn't served from the image cache", () => {
    const outdated = Object.entries(pictures).flatMap(([locale, maps]) =>
      Object.entries(maps).flatMap(([id, picture]) => {
        const hash = createHash("sha256")
          .update(readFileSync(join(PUBLIC, picture.url)))
          .digest("hex");

        return hash.startsWith(picture.version) ? [] : [`${locale} ${id}`];
      }),
    );

    expect(outdated).toStrictEqual([]);
  });
});
