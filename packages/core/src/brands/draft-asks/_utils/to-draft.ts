import { type DraftedArea, type DraftedScreen } from "@zoonk/ai/tasks/brands/drafted-lesson";
import { toPartArea } from "../../../library/steps/contract/picture-part";
import { toShownAddress } from "../../lesson-drafts/action-address";
import { type LessonDraft } from "../../lesson-drafts/draft-contract";
import { type DraftAskInput } from "../contract";

type Place = Exclude<DraftAskInput, { kind: "language" }>;

/** Around so much of the picture, a frame only cuts its edge. */
const NEARLY_ALL = 0.95;
/** Less of it than any product fills, so what's marked is something on the product. */
const HARDLY_ANY = 0.1;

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
  if (!area || (ring && !holds(area, ring))) {
    return null;
  }

  const share = area.width * area.height;
  return share > HARDLY_ANY && share < NEARLY_ALL ? area : null;
}

type Marked = Pick<DraftedScreen, "press"> & { clip?: object | null };

/**
 * What a screen shows of its picture, and what's pressed on it. Only a clip has a `part`: it's cut to
 * that as it's taken, since the rest of a clip couldn't be cut off later.
 */
export function placeScreen(
  { clip, press }: Marked,
  { area, index }: { area: DraftedArea | null; index: number },
): { frame: DraftedArea | null; part: DraftedArea | null; ring: DraftedArea | null } {
  // The first screen shows what they'll have at the end, so there's nothing to press on it.
  const ring = index === 0 ? null : press;
  const part = toFrame(area, ring);

  return clip && part
    ? { frame: null, part, ring: ring && toPartArea(ring, part) }
    : { frame: part, part: null, ring };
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
  screens: readonly (DraftedScreen & Marked & { pictureId: string | null })[];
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
    screens: screens.map((screen, index) => {
      const { frame, ring } = placeScreen(screen, { area, index });

      return {
        alt: screen.shows,
        frame,
        id: crypto.randomUUID(),
        pictureId: screen.pictureId,
        ring,
        text: screen.line,
        type: "picture",
      };
    }),
    title: place.title.trim() || title,
  };
}
