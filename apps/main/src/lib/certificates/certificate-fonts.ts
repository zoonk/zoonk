import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type ImageResponse } from "next/og";
import { FONT_WEIGHTS } from "./certificate-spec";

export type SatoriFont = NonNullable<
  NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]
>[number];

type FontFile = Pick<SatoriFont, "name" | "weight"> & { file: string };

const FONTS_DIR = join(process.cwd(), "src/lib/certificates/fonts");

/*
 * Satori takes no variable fonts, so each weight the design uses is its own instance. These copies
 * carry no kerning: the Satori inside `next/og` leaves a wide gap after every word it kerns
 * (https://github.com/vercel/next.js/issues/101100).
 */
const LATIN_FONTS: FontFile[] = [
  { file: "Geist-400.ttf", name: "Geist", weight: 400 },
  { file: "Geist-500.ttf", name: "Geist", weight: 500 },
  { file: "Geist-560.ttf", name: "Geist", weight: FONT_WEIGHTS.kind },
  { file: "Geist-620.ttf", name: "Geist", weight: FONT_WEIGHTS.readout },
  { file: "Geist-640.ttf", name: "Geist", weight: FONT_WEIGHTS.brand },
  { file: "GeistMono-400.ttf", name: "Geist Mono", weight: 400 },
  { file: "GeistMono-500.ttf", name: "Geist Mono", weight: 500 },
  { file: "GeistMono-600.ttf", name: "Geist Mono", weight: 600 },
  { file: "NotoSans-400.ttf", name: "Noto Sans", weight: 400 },
];

/** A certificate's own words in Japanese or Korean, which Geist doesn't draw. */
const LOCALE_FONTS: Record<string, FontFile[]> = {
  ja: [{ file: "NotoSansJP-400.ttf", name: "Noto Sans JP", weight: 400 }],
  ko: [{ file: "NotoSansKR-400.ttf", name: "Noto Sans KR", weight: 400 }],
};

async function loadFont({ file, ...font }: FontFile): Promise<SatoriFont> {
  return { ...font, data: await readFile(join(FONTS_DIR, file)), style: "normal" };
}

const loaded = new Map<string, Promise<SatoriFont[]>>();

/** The same array each time, so Satori parses each font once per instance. */
function loadFonts(key: string, files: FontFile[]): Promise<SatoriFont[]> {
  const cached = loaded.get(key);

  if (cached) {
    return cached;
  }

  const fonts = Promise.all(files.map((font) => loadFont(font)));

  loaded.set(key, fonts);
  // oxlint-disable-next-line zoonk/no-silent-catch -- Only drops the failed load so the next certificate tries again; the caller awaits the same promise and gets the failure.
  fonts.catch(() => loaded.delete(key));
  return fonts;
}

export function getCertificateFonts(locale: string): Promise<SatoriFont[]> {
  return loadFonts(locale, [...LATIN_FONTS, ...(LOCALE_FONTS[locale] ?? [])]);
}
