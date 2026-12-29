import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type SatoriFont, satoriFonts } from "@zoonk/core/images/satori-fonts";
import { FONT_WEIGHTS } from "./certificate-spec";

const [kind, readout, mono, monoMedium, monoSemibold] = await Promise.all([
  readFile(join(process.cwd(), "src/lib/certificates/fonts/Geist-560.ttf")),
  readFile(join(process.cwd(), "src/lib/certificates/fonts/Geist-620.ttf")),
  readFile(join(process.cwd(), "src/lib/certificates/fonts/GeistMono-400.ttf")),
  readFile(join(process.cwd(), "src/lib/certificates/fonts/GeistMono-500.ttf")),
  readFile(join(process.cwd(), "src/lib/certificates/fonts/GeistMono-600.ttf")),
]);

export const certificateFonts: SatoriFont[] = [
  ...satoriFonts,
  { data: kind, name: "Geist", style: "normal", weight: FONT_WEIGHTS.kind },
  { data: readout, name: "Geist", style: "normal", weight: FONT_WEIGHTS.readout },
  { data: mono, name: "Geist Mono", style: "normal", weight: 400 },
  { data: monoMedium, name: "Geist Mono", style: "normal", weight: 500 },
  { data: monoSemibold, name: "Geist Mono", style: "normal", weight: 600 },
];
