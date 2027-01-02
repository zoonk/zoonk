import { existsSync } from "node:fs";
import { join } from "node:path";
import { type Pieces } from "@zoonk/ui/components/poster";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { CAST, getCastName } from "./cast";
import { DRAWING_PIECES, SCENE_PIECES, SCREEN_PIECES, TOOL_PIECES } from "./pieces";
import pieces from "./pieces.json";
import { FEATURE_LOOKS, SOLUTION_LOOKS, getArtSrc } from "./tones";

const PUBLIC = join(import.meta.dirname, "../../../public");
const { screens, tools }: Pieces = pieces;

describe("the public site's pictures", () => {
  it("has every piece on disk in every language and theme", () => {
    const names = [DRAWING_PIECES, SCREEN_PIECES, SCENE_PIECES, TOOL_PIECES].flatMap((kind) =>
      Object.keys(kind),
    );

    const missing = names.flatMap((name) =>
      SUPPORTED_LOCALES.flatMap((locale) => {
        const shots = tools?.[name] ?? screens[name]?.[locale];
        const files = shots ? [shots.dark.src, shots.light.src] : ["no picture"];

        return files
          .filter((src) => !existsSync(join(PUBLIC, src)))
          .map((src) => `${name} ${locale}: ${src}`);
      }),
    );

    expect(missing).toStrictEqual([]);
  });

  it("has every character and every page's picture on disk", () => {
    const cast = CAST.map((pose) => `/marketing/cast/${getCastName(pose)}.svg`);

    const looks = [...Object.values(FEATURE_LOOKS), ...Object.values(SOLUTION_LOOKS)].map((look) =>
      getArtSrc(look.art),
    );

    expect([...cast, ...looks].filter((src) => !existsSync(join(PUBLIC, src)))).toStrictEqual([]);
  });
});
