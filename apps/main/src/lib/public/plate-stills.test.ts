import { existsSync } from "node:fs";
import { join } from "node:path";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { getStill } from "./examples/stills";
import { PLATES, getPlateCrop } from "./plate-stills";

const PUBLIC = join(import.meta.dirname, "../../../public");

describe("plate stills", () => {
  it("gives every plate a capture on disk in every language and theme, at each size", () => {
    const missing = Object.entries(PLATES).flatMap(([name, plate]) =>
      SUPPORTED_LOCALES.flatMap((locale) =>
        [plate.laptop, plate.tablet, plate.phone].flatMap((size) => {
          const crop = getPlateCrop(size);
          const still = getStill({ crop, locale, screen: plate.screen });

          const found =
            still &&
            existsSync(join(PUBLIC, still.light.src)) &&
            existsSync(join(PUBLIC, still.dark.src));

          return found ? [] : [`${name}: ${plate.screen} ${locale} ${crop}`];
        }),
      ),
    );

    expect(missing).toStrictEqual([]);
  });
});
