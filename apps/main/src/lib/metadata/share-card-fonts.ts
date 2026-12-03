import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type SatoriFont } from "@/lib/certificates/certificate-fonts";
import { FONT_WEIGHTS } from "@/lib/certificates/certificate-spec";

/*
 * A link's share card: its words, and the brand and title in the brand's weight. Read while the
 * module loads: Next doesn't wait for a file read when it prerenders a card, and a card still
 * waiting on one is silently left to render on every request. Words in a script Geist doesn't draw
 * are fetched as `next/og` does without fonts of its own.
 *
 * Each path is spelled out whole, so the build ships these three files with the share cards, not
 * the certificate's whole fonts folder.
 */
const [regular, brand, fallback] = await Promise.all([
  readFile(join(process.cwd(), "src/lib/certificates/fonts/Geist-400.ttf")),
  readFile(join(process.cwd(), "src/lib/certificates/fonts/Geist-640.ttf")),
  readFile(join(process.cwd(), "src/lib/certificates/fonts/NotoSans-400.ttf")),
]);

export const shareCardFonts: SatoriFont[] = [
  { data: regular, name: "Geist", style: "normal", weight: 400 },
  { data: brand, name: "Geist", style: "normal", weight: FONT_WEIGHTS.brand },
  { data: fallback, name: "Noto Sans", style: "normal", weight: 400 },
];
