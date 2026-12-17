import { type TestCase } from "@/lib/types";
import outlines from "./site-outlines.json" with { type: "json" };
import { type MindMapCheckExpected, type MindMapCheckInput, type PictureError } from "./test-cases";

type SiteMap = keyof typeof outlines;

/**
 * The public Mind maps page's pictures in the languages the letter-mark cases don't cover (Main's
 * `examples/mind-maps`), each read letter by letter at twice its size.
 */
const SITE_ERRORS: Record<SiteMap, PictureError[]> = {
  "de-atom": [],
  "de-percent": [],
  "en-atom": [],
  "en-percent": [],
  "es-atom": [],
  "es-percent": [],
  "fr-atom": [],
  "fr-percent": [],
  "it-atom": [],
  "it-percent": [],
  "ja-atom": [],
  "ja-percent": [],
  "ko-atom": [
    { right: "마침표는", shown: "바침표는" },
    { right: "마침표의", shown: "마침하의" },
    { right: "원자", shown: "원저", within: "원자 하나는" },
  ],
  "ko-percent": [],
  "pt-atom": [],
  "pt-percent": [],
};

export const SITE_CASES: TestCase<MindMapCheckExpected, MindMapCheckInput>[] = Object.entries(
  SITE_ERRORS,
).map(([map, errors]) => {
  const language = map.split("-")[0] ?? "en";

  return {
    expected: { errors },
    id: `site-${map}`,
    language,
    origin: "production" as const,
    userInput: { imageFile: `site-${map}.webp`, language, structure: outlines[map as SiteMap] },
  };
});
