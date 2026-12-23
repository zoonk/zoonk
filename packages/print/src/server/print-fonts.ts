import { accessSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PACKAGES } from "./packages-folder";

const FONTS = join(PACKAGES, "print/fonts");
const EVERY_SCRIPT = join(PACKAGES, "core/src/images/fonts");

/** Names are in any script; these come in one weight. */
const OTHER_SCRIPTS = [
  "Arabic",
  "Armenian",
  "Bengali",
  "Devanagari",
  "Ethiopic",
  "Georgian",
  "Gujarati",
  "Gurmukhi",
  "Hebrew",
  "Kannada",
  "Malayalam",
  "Tamil",
  "Telugu",
  "Thai",
];

type Family = { bold?: string; name: string; regular: string };

const CJK = join(EVERY_SCRIPT, "NotoSansCJK-650.otf");

/** In the order they're looked in for a character. */
const FAMILIES: Family[] = [
  { bold: join(FONTS, "Geist-600.ttf"), name: "Geist", regular: join(FONTS, "Geist-400.ttf") },
  {
    bold: join(EVERY_SCRIPT, "NotoSans-650.ttf"),
    name: "Noto Sans",
    regular: join(FONTS, "NotoSans-400.ttf"),
  },
  { bold: CJK, name: "Noto Sans JP", regular: join(FONTS, "NotoSansJP-400.ttf") },
  { bold: CJK, name: "Noto Sans KR", regular: join(FONTS, "NotoSansKR-400.ttf") },
  { name: "Noto Sans CJK", regular: CJK },
  ...OTHER_SCRIPTS.map((script) => ({
    name: `Noto Sans ${script}`,
    regular: join(EVERY_SCRIPT, `NotoSans${script}-650.ttf`),
  })),
  { name: "Noto Sans Math", regular: join(EVERY_SCRIPT, "NotoSansMath-Regular.ttf") },
];

const MONO: Family = { name: "Geist Mono", regular: join(FONTS, "GeistMono-400.ttf") };

/** A font left out of a bundle throws here: Chromium would print empty boxes without a word. */
function toFace({ file, name, weight }: { file: string; name: string; weight: string }): string {
  accessSync(file);
  return `@font-face { font-family: "${name}"; font-weight: ${weight}; src: url("${pathToFileURL(file).href}"); }`;
}

function toFaces({ bold, name, regular }: Family): string[] {
  return bold
    ? [toFace({ file: regular, name, weight: "400" }), toFace({ file: bold, name, weight: "600" })]
    : [toFace({ file: regular, name, weight: "400 600" })];
}

/** The server has no fonts of its own. Each weight is a file, since Chromium draws a variable font's letters as shapes. */
export function getPrintFonts(): string {
  const stack = FAMILIES.map(({ name }) => `"${name}"`).join(", ");

  return [
    ...[...FAMILIES, MONO].flatMap((family) => toFaces(family)),
    `:root { --print-font: ${stack}; --print-mono: "${MONO.name}", ${stack}; }`,
  ].join("\n");
}
