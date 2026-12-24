"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useRef } from "react";

/** As core keeps it, so what was drawn can be shown back the same. */
const WIDTH = 360;
const HEIGHT = 120;
/** A finger reports far more points than a line needs. */
const LEAST_MOVE = 3;

type Point = { x: number; y: number };

function within(value: number, most: number): number {
  return Math.min(most, Math.max(0, Math.round(value)));
}

function toPoint({ clientX, clientY, currentTarget }: React.PointerEvent<SVGSVGElement>): Point {
  const box = currentTarget.getBoundingClientRect();

  return {
    x: within(((clientX - box.left) / box.width) * WIDTH, WIDTH),
    y: within(((clientY - box.top) / box.height) * HEIGHT, HEIGHT),
  };
}

/** A line to draw their name on with a finger. Whoever can't, signs with the button alone. */
export function SignatureBox({
  drawing,
  name,
  onChange,
}: {
  /** The path drawn so far, empty for none. */
  drawing: string;
  name: string;
  onChange: (drawing: string) => void;
}) {
  const t = useExtracted();
  const last = useRef<Point | null>(null);

  return (
    <div className="flex flex-col gap-2">
      <div className="border-input relative rounded-2xl border border-dashed">
        <svg
          aria-label={t({
            description: "Names a box where somebody draws their signature with a finger.",
            message: "Your signature",
          })}
          className="h-auto w-full cursor-crosshair touch-none"
          fill="none"
          // oxlint-disable-next-line zoonk/held-press-control -- A line drawn has nothing to replay once scripts run.
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            last.current = toPoint(event);
          }}
          onPointerMove={(event) => {
            const from = last.current;
            const to = toPoint(event);

            if (!from || Math.hypot(to.x - from.x, to.y - from.y) < LEAST_MOVE) {
              return;
            }

            const isGoingOn = drawing.endsWith(`${from.x} ${from.y}`);
            const start = isGoingOn ? drawing : `${drawing} M${from.x} ${from.y}`.trim();
            last.current = to;
            onChange(`${start} L${to.x} ${to.y}`);
          }}
          onPointerUp={() => {
            last.current = null;
          }}
          role="img"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.5"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        >
          {drawing && <path d={drawing} />}
        </svg>
        {!drawing && (
          <span className="text-muted-foreground pointer-events-none absolute inset-0 flex items-center justify-center text-sm">
            {t({
              description: "In an empty box where somebody signs with a finger.",
              message: "Sign here with your finger, if you want",
            })}
          </span>
        )}
      </div>
      <div className="text-muted-foreground flex min-h-8 items-center justify-between text-xs">
        <span>{name}</span>
        {drawing && (
          <Button edge="end" onClick={() => onChange("")} size="sm" variant="ghost">
            {t({
              description: "[replay] Clears a signature to draw it again.",
              id: "signAgain",
              message: "Again",
            })}
          </Button>
        )}
      </div>
    </div>
  );
}
