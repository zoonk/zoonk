import { existsSync } from "node:fs";
import { join } from "node:path";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import manifest from "./examples/stills.json";
import { PLATES, getPlateCrop } from "./plate-stills";

const PUBLIC = join(import.meta.dirname, "../../../public");

type Shots = Record<string, Record<"dark" | "light", Record<string, { src: string }>>>;
const stills: Record<string, Shots> = manifest;

describe("plate stills", () => {
  it("has every plate's capture in every language and theme, at each size, on disk", () => {
    const missing = Object.entries(PLATES).flatMap(([name, plate]) =>
      SUPPORTED_LOCALES.flatMap((locale) =>
        (["light", "dark"] as const).flatMap((theme) =>
          [plate.laptop, plate.tablet, plate.phone].flatMap((size) => {
            const crop = getPlateCrop(size);
            const file = stills[plate.screen]?.[locale]?.[theme][crop];
            const found = file && existsSync(join(PUBLIC, file.src));
            return found ? [] : [`${name}: ${plate.screen} ${locale} ${theme} ${crop}`];
          }),
        ),
      ),
    );

    expect(missing).toStrictEqual([]);
  });
});
