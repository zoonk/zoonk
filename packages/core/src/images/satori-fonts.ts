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

/**
 * Every picture `next/og` draws takes these: it downloads any letter it has no font for, and when
 * that fails it draws the picture without the letter and without an error.
 */
export const satoriFonts: SatoriFont[] = [
  { data: regular, name: "Geist", style: "normal", weight: 400 },
  { data: medium, name: "Geist", style: "normal", weight: 500 },
  { data: title, name: "Geist", style: "normal", weight: SATORI_TITLE_WEIGHT },
  { data: latin, name: "Noto Sans", style: "normal", weight: 400 },
  { data: latinTitle, name: "Noto Sans", style: "normal", weight: SATORI_TITLE_WEIGHT },
  { data: japanese, name: "Noto Sans JP", style: "normal", weight: 400 },
  { data: japaneseTitle, name: "Noto Sans JP", style: "normal", weight: SATORI_TITLE_WEIGHT },
  { data: korean, name: "Noto Sans KR", style: "normal", weight: 400 },
  { data: koreanTitle, name: "Noto Sans KR", style: "normal", weight: SATORI_TITLE_WEIGHT },
];
