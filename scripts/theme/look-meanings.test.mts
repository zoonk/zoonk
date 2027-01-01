import { describe, expect, it } from "vitest";
import { LOOK_MEANINGS } from "../../packages/ui/src/lib/company-look.ts";
import { readPalette } from "./read-palette.mts";

describe("a company's page in its own look", () => {
  it.each(["dark", "light"] as const)(
    "keeps the theme's %s colors for what means something",
    (mode) => {
      const { tokens } = readPalette();

      const theme = Object.fromEntries(
        Object.keys(LOOK_MEANINGS[mode]).map((name) => [name, tokens[mode].get(name.slice(2))]),
      );

      expect(LOOK_MEANINGS[mode]).toStrictEqual(theme);
    },
  );
});
