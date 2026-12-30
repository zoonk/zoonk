import { type DraftedArea, type DraftedScreen } from "@zoonk/ai/tasks/brands/drafted-lesson";
import { toShownAddress } from "../../lesson-drafts/action-address";
import { type LessonDraft } from "../../lesson-drafts/draft-contract";
import { type DraftAskInput } from "../contract";

type Place = Exclude<DraftAskInput, { kind: "language" }>;

/** Around so much of the picture, a frame only cuts its edge. */
const NEARLY_ALL = 0.95;

function holds(outer: DraftedArea, inner: DraftedArea): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

/** The product alone, without the computer's own bars, unless that would cut the ring off. */
function toFrame(area: DraftedArea | null, ring: DraftedArea | null): DraftedArea | null {
  if (!area || area.width * area.height >= NEARLY_ALL || (ring && !holds(area, ring))) {
    return null;
  }

  return area;
}

/** A lesson our AI wrote, as if someone had made it by hand. */
export function toDraft({
  area = null,
  button,
  place,
  screens,
  title,
  website,
}: {
  area?: DraftedArea | null;
  button: string;
  place: Pick<Place, "language" | "problemId" | "productId" | "title">;
  screens: readonly (DraftedScreen & { pictureId: string | null })[];
  title: string;
  /** Where the product lives, for the last button until someone says better. */
  website: string | null;
}): LessonDraft {
  return {
    action: { label: button, url: website ? toShownAddress(website) : "" },
    kind: "howTo",
    language: place.language,
    problemId: place.problemId,
    productId: place.productId,
    screens: screens.map(({ line, pictureId, press, shows }, index) => {
      // The first screen shows what they'll have at the end, so there's nothing to press on it.
      const ring = index === 0 ? null : press;

      return {
        alt: shows,
        frame: toFrame(area, ring),
        id: crypto.randomUUID(),
        pictureId,
        ring,
        text: line,
        type: "picture",
      };
    }),
    title: place.title.trim() || title,
  };
}
