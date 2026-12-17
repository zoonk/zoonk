import { type MindMapOutline } from "@zoonk/core/mind-maps/mind-map-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import outlines from "./outlines.json";
import pictures from "./pictures.json";

export type ExampleMindMapId = "atom" | "percent";

/**
 * `url` carries the picture's content hash as `?v=`: the image optimizer keeps a picture for 30 days
 * under its URL, so a redrawn file at the same path needs a new one (`next.config.ts` allows it).
 */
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

  const picture = pictures[locale][id];

  return {
    outline,
    picture: picture && {
      height: picture.height,
      url: `${picture.url}?v=${picture.version}`,
      width: picture.width,
    },
  };
}
