import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { readModes, readTailwindPalette } from "./palette.mts";
import { readPosterField } from "./poster-field.mts";
import { readRadii } from "./radius.mts";
import { readSubjects } from "./subject-palette.mts";

export function readPalette() {
  const repoRoot = new URL("../../", import.meta.url);
  // The tokens (`base.css`, `globals.css`) and the theme that names them (`theme.css`).
  const globalsCss = ["base.css", "globals.css", "theme.css"]
    .map((name) => readFileSync(new URL(`packages/ui/src/styles/${name}`, repoRoot), "utf8"))
    .join("\n");

  const tailwindTheme = createRequire(new URL("packages/ui/package.json", repoRoot)).resolve(
    "tailwindcss/theme.css",
  );

  return {
    palette: readTailwindPalette(readFileSync(tailwindTheme, "utf8")),
    posterField: readPosterField(
      readFileSync(new URL("packages/ui/src/styles/posters.css", repoRoot), "utf8"),
    ),
    radii: readRadii(globalsCss),
    subjects: readSubjects(globalsCss),
    tokens: readModes(globalsCss),
  };
}
