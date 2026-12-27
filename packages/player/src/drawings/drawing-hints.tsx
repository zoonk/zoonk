import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { type DragMove, type Spot, findKnob, getDragWay } from "./_utils/drawing-moves";
import { getDragHand, getTapHand } from "./_utils/hand-way";
import { getCenter, getPictureShapes } from "./_utils/painted-shapes";
import { DrawingHand } from "./drawing-hand";
import { DrawingDragHandle } from "./drawing-handles";

export type DraggedThing = { at: number; isHeld: boolean; move: DragMove; spot: Spot };

/** What says a finger can do something here: a handle on what's dragged, and a hand that does it. */
export function DrawingHints({
  drags,
  drawing,
  picture,
  showsHand,
  taps,
}: {
  drags: readonly DraggedThing[];
  drawing: LessonDrawing;
  picture: number;
  showsHand: boolean;
  taps: readonly Spot[];
}) {
  const shapes = getPictureShapes(drawing, picture);
  const [drag] = drags;

  const getWay = () => {
    if (!drag) {
      return getTapHand(taps.map((spot) => getCenter(spot)));
    }

    const { at, move, spot } = drag;
    const middle = getCenter(spot);
    const knob = findKnob(spot, shapes);
    const handle = { x: middle.x + (knob?.x ?? 0), y: middle.y + (knob?.y ?? 0) };

    return getDragHand({ at, handle, stops: getDragWay(drawing, move) });
  };

  const way = showsHand ? getWay() : null;

  return (
    <>
      {drags.map(({ at, isHeld, move, spot }) => (
        <DrawingDragHandle
          at={at}
          isHeld={isHeld}
          key={move.id}
          shapes={shapes}
          spot={spot}
          stops={getDragWay(drawing, move)}
        />
      ))}
      {way && <DrawingHand isChoice={!drag && taps.length > 1} way={way} />}
    </>
  );
}
