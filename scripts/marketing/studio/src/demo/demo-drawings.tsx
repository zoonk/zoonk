"use client";

import { type DrawingArea } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { DrawingBoard } from "@zoonk/player/drawings/drawing-board";

const HUNDRED = 100;
const RUN = { frames: [{ ms: 0, picture: 0 }], id: "still" };

function percent(part: number, whole: number): string {
  return `${(part / whole) * HUNDRED}%`;
}

/** A lesson's drawing with no words in it, the same picture in every language, cut to its part. */
export function DemoDrawing({ drawing, part }: { drawing: LessonDrawing; part: DrawingArea }) {
  return (
    <div className="bg-background p-3" data-drawing-piece="">
      <div className="bg-muted/50 rounded-xl p-3">
        <div
          className="relative w-full overflow-hidden"
          style={{ aspectRatio: `${part.width} / ${part.height}` }}
        >
          <div
            className="absolute *:max-w-none"
            style={{
              left: percent(-part.x, part.width),
              top: percent(-part.y, part.height),
              width: percent(drawing.width, part.width),
            }}
          >
            <DrawingBoard drawing={drawing} place={0} run={RUN} soundsEnabled={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
