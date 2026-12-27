"use client";

import { type DrawingMove } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { cn } from "@zoonk/ui/lib/utils";
import { type PointerEvent, useRef } from "react";
import { startActivityAudio } from "../activities/_utils/activity-audio";
import {
  type DragMove,
  type Spot,
  type TapMove,
  crossesRing,
  fitRing,
  getDragPosition,
  getSpot,
  getSpotsPicture,
  haveRoomForRings,
} from "./_utils/drawing-moves";
import { playDrawingTone } from "./_utils/drawing-tones";
import { type PaintedShape } from "./_utils/painted-shapes";
import { toPlainShapes } from "./_utils/plain-shapes";
import { DragControl, TapControl } from "./drawing-controls";
import { DrawingRing } from "./drawing-handles";
import { DrawingHints } from "./drawing-hints";
import { DrawingShapes } from "./drawing-shapes";
import "./drawing.css";
import { type DrawingRun, useDrawingRun } from "./use-drawing-run";
import { useHeldMove } from "./use-held-move";

const MARK_ROOM = 4;
/** The highlighter's box around a word, as parts of its letters' size. */
const MARK_HEIGHT = 1.4;
const MARK_RISE = 1.06;

/** The new names a screen explains, marked on the drawing as in its text. */
function MarkedWords({
  marks,
  shapes,
}: {
  marks: readonly string[];
  shapes: readonly PaintedShape[];
}) {
  return shapes.map(
    (shape) =>
      shape.kind === "text" &&
      marks.includes(shape.id) && (
        <rect
          className="fill-warning/28"
          height={shape.size * MARK_HEIGHT}
          key={shape.id}
          rx={MARK_ROOM}
          width={shape.width + MARK_ROOM * 2}
          x={shape.x - MARK_ROOM}
          y={shape.y - shape.size * MARK_RISE}
        />
      ),
  );
}

/** A ring around each thing to tap, or a nod when the rings would be on top of each other. */
function getTapHints(spots: readonly Spot[]) {
  return haveRoomForRings(spots)
    ? { ringed: spots }
    : { nodding: new Set(spots.map(({ id }) => id)), ringed: [] };
}

const NO_MARKS: readonly string[] = [];
const NO_MOVES: readonly DrawingMove[] = [];

/**
 * The lesson's drawing on a screen. `moves` are what a finger can do now, and `hints` shows them:
 * a ring to tap, arrows to drag, and with `showsHand` a hand doing it. Without `isTouched` it's only
 * looked at, so nothing on it looks like a button, and `children` are drawn over it. What a place shows once its film has run (`hasPlayed`) isn't told
 * before, or somebody listening would hear how it ends.
 */
export function DrawingBoard({
  children,
  drawing,
  hasPlayed = false,
  hints = false,
  isTouched = false,
  marks = NO_MARKS,
  moves = NO_MOVES,
  onMove,
  onSettled,
  place,
  run,
  showsHand = false,
  soundsEnabled,
}: {
  children?: React.ReactNode;
  drawing: LessonDrawing;
  hasPlayed?: boolean;
  hints?: boolean;
  isTouched?: boolean;
  marks?: readonly string[];
  moves?: readonly DrawingMove[];
  onMove?: (place: number) => void;
  onSettled?: (runId: string) => void;
  place: number;
  run: DrawingRun;
  showsHand?: boolean;
  soundsEnabled: boolean;
}) {
  const picture = useRef<SVGSVGElement>(null);
  const motion = useDrawingRun({ drawing, onSettled, run, soundsEnabled });

  const go = (to: number | undefined) => {
    if (to !== undefined && to !== place) {
      onMove?.(to);
    }
  };

  const { held, pointerFor, ...holding } = useHeldMove({
    drawing,
    onDrop: (shapes, to) => {
      motion.dropAt(shapes);
      go(to);
    },
    pointOf: (event: PointerEvent) => {
      const box = picture.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 1, 1);

      return {
        x: ((event.clientX - box.left) / box.width) * drawing.width,
        y: ((event.clientY - box.top) / box.height) * drawing.height,
      };
    },
  });

  const moving = holding.shapes ?? motion.shapes;
  const shapes = isTouched ? moving : toPlainShapes(drawing, moving);
  const { film = [], label = "", picture: ownPicture = 0 } = drawing.places[place] ?? {};
  const told = film.length === 0 || hasPlayed ? label : "";
  const spotsPicture = getSpotsPicture({ drawing, hasPlayed, place });
  const spotOf = (id: string) => getSpot(drawing, spotsPicture, id);

  const taps = moves.filter((move): move is TapMove => move.kind === "tap");

  const drags = moves
    .filter((move): move is DragMove => move.kind === "drag")
    .map((move) => {
      const spot = spotOf(move.id);
      const isHeld = held?.move.id === move.id;
      const at = isHeld ? held.at : getDragPosition({ drawing, move, place, spot });
      return { at, isHeld, move, spot };
    });

  const tapSpots = taps.map(({ id }) => fitRing(spotOf(id), shapes));
  const { nodding, ringed } = getTapHints(hints ? tapSpots : []);
  const isCrossed = (shape: PaintedShape) => crossesRing(shape, ringed);

  const tap = async (move: TapMove) => {
    go(move.to);

    if (soundsEnabled) {
      await startActivityAudio();
      playDrawingTone("click");
    }
  };

  return (
    <div className="relative mx-auto w-full max-w-90 select-none">
      <svg
        aria-hidden={!told}
        aria-label={told}
        className={cn(
          "block w-full overflow-visible",
          isTouched
            ? "[--drawing-panel:color-mix(in_oklab,var(--muted)_50%,var(--background))]"
            : "[--drawing-panel:var(--background)]",
        )}
        data-place={place}
        data-slot="lesson-drawing"
        ref={picture}
        role="img"
        viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      >
        <MarkedWords marks={marks} shapes={shapes} />
        <DrawingShapes
          icons={drawing.icons}
          nodding={nodding}
          shapes={shapes.filter((shape) => !isCrossed(shape))}
        />
        {ringed.map((spot) => (
          <DrawingRing key={spot.id} spot={spot} />
        ))}
        <g className="stroke-(--drawing-panel)" strokeWidth={3}>
          <DrawingShapes
            icons={drawing.icons}
            shapes={shapes.filter((shape) => isCrossed(shape))}
          />
        </g>
        {children}
        {hints && (
          <DrawingHints
            drags={drags}
            drawing={drawing}
            picture={ownPicture}
            showsHand={showsHand && !held}
            taps={tapSpots}
          />
        )}
      </svg>

      {taps.map((move) => (
        <TapControl
          drawing={drawing}
          key={move.id}
          move={move}
          onTap={() => void tap(move)}
          spot={spotOf(move.id)}
        />
      ))}

      {drags.map(({ at, move, spot }) => (
        <DragControl
          at={at}
          drawing={drawing}
          key={move.id}
          move={move}
          onStep={go}
          pointer={pointerFor(move, at)}
          spot={spot}
        />
      ))}

      <span aria-live="polite" className="sr-only">
        {moves.length > 0 && told}
      </span>
    </div>
  );
}
