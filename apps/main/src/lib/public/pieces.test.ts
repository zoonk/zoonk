import { existsSync } from "node:fs";
import { join } from "node:path";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { CAST, getCastName } from "./cast";
import { getPieceShots } from "./piece-shots";
import { DRAWING_PIECES, type PieceName, SCENE_PIECES, SCREEN_PIECES, TOOL_PIECES } from "./pieces";
import { FEATURE_LOOKS, SOLUTION_LOOKS, getArtSrc } from "./tones";

const PUBLIC = join(import.meta.dirname, "../../../public");

function isPieceName(name: string): name is PieceName {
  return [DRAWING_PIECES, SCREEN_PIECES, SCENE_PIECES, TOOL_PIECES].some(
    (pieces) => name in pieces,
  );
}

describe("the public site's pictures", () => {
  it("has every piece on disk in every language and theme", () => {
    const names = [DRAWING_PIECES, SCREEN_PIECES, SCENE_PIECES, TOOL_PIECES]
      .flatMap((pieces) => Object.keys(pieces))
      .filter((name) => isPieceName(name));

    const missing = names.flatMap((name) =>
      SUPPORTED_LOCALES.flatMap((locale) => {
        const { dark, light } = getPieceShots({ locale, name });

        return [dark, light]
          .filter((file) => !existsSync(join(PUBLIC, file.src)))
          .map((file) => `${name} ${locale}: ${file.src}`);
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
