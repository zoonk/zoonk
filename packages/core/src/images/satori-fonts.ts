import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type ImageResponse } from "next/og";

export type SatoriFont = NonNullable<
  NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]
>[number];

/** The 640 cuts, by the weight Satori finds them under. */
export const SATORI_TITLE_WEIGHT = 800;

/*
 * Read while the module loads: Next doesn't wait for a file read when it prerenders a picture, and
 * leaves one still waiting on it to render on every request. Each path is spelled out whole, so a
 * function ships these files and no others.
 */
const [regular, medium, title, latin, latinTitle, japanese, japaneseTitle, korean, koreanTitle] =
  await Promise.all([
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/Geist-400.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/Geist-500.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/Geist-640.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/NotoSans-400.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/NotoSans-640.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/NotoSansJP-400.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/NotoSansJP-640.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/NotoSansKR-400.ttf")),
    readFile(join(process.cwd(), "../../packages/core/src/images/satori-fonts/NotoSansKR-640.ttf")),
  ]);

/** Asked for 500, Satori takes the bold cut over the regular one, so the regular one answers for both. */
function getFallbackFonts(name: string, cuts: { regular: Buffer; title: Buffer }): SatoriFont[] {
  return [
    { data: cuts.regular, name, style: "normal", weight: 400 },
    { data: cuts.regular, name, style: "normal", weight: 500 },
    { data: cuts.title, name, style: "normal", weight: SATORI_TITLE_WEIGHT },
  ];
}

/**
 * Every picture `next/og` draws takes these: it downloads any letter it has no font for, and when
 * that fails it draws the picture without the letter and without an error.
 */
export const satoriFonts: SatoriFont[] = [
  { data: regular, name: "Geist", style: "normal", weight: 400 },
  { data: medium, name: "Geist", style: "normal", weight: 500 },
  { data: title, name: "Geist", style: "normal", weight: SATORI_TITLE_WEIGHT },
  ...getFallbackFonts("Noto Sans", { regular: latin, title: latinTitle }),
  ...getFallbackFonts("Noto Sans JP", { regular: japanese, title: japaneseTitle }),
  ...getFallbackFonts("Noto Sans KR", { regular: korean, title: koreanTitle }),
];
