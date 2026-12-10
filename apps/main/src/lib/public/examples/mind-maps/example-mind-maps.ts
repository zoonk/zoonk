import { type MindMapOutline } from "@zoonk/core/mind-maps/mind-map-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import outlines from "./outlines.json";
import pictures from "./pictures.json";

export type ExampleMindMapId = "atom" | "percent";

type Picture = { height: number; url: string; width: number };

/**
 * The public pages' example mind maps: drawn once per language from fixed outlines by the same
 * drawing and word check learners' maps go through (`apps/evals/scripts/draw-marketing-mind-maps.ts`).
 * A picture that failed its check twice is null, and the page shows its outline instead.
 */
export function getExampleMindMap({
  id,
  locale,
}: {
  id: ExampleMindMapId;
  locale: SupportedLocale;
}): { outline: MindMapOutline; picture: Picture | null } {
  const structure = outlines[locale][id];

  const outline: MindMapOutline = {
    ...structure,
    branches: structure.branches.map(({ explanation, points, title }) => ({
      explanation,
      points,
      title,
    })),
  };

  const picture: Picture | null = pictures[locale][id];
  return { outline, picture };
}
