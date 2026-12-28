import { type DrawingArea } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { getEndPicture, getPictureShapes } from "./_utils/painted-shapes";
import { DrawingLook } from "./drawing-look";
import { DrawingShapes } from "./drawing-shapes";

/**
 * The whole drawing at one place, as it opens there or once its film `hasPlayed`, for somebody who
 * judges it rather than plays it.
 */
export function DrawingStill({
  alt,
  drawing,
  hasPlayed = false,
  look,
  place,
}: {
  alt: string;
  drawing: LessonDrawing;
  hasPlayed?: boolean;
  look?: DrawingArea;
  place: number;
}) {
  const picture = hasPlayed ? getEndPicture(drawing, place) : (drawing.places[place]?.picture ?? 0);

  return (
    <svg
      aria-label={alt}
      className="block w-full overflow-visible [--drawing-panel:var(--background)]"
      data-slot="drawing-still"
      role="img"
      viewBox={`0 0 ${drawing.width} ${drawing.height}`}
    >
      <DrawingShapes icons={drawing.icons} shapes={getPictureShapes(drawing, picture)} />
      {look && <DrawingLook drawing={drawing} look={look} />}
    </svg>
  );
}
