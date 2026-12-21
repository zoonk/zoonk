"use client";

import { useExtracted } from "next-intl";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";

type Point = readonly [x: number, y: number];

const WIDTH = 360;
const HEIGHT = 330;
const EDGE = 24;
const GRID = 50;
const STEP = 8;
const REACH = 26;
const ARC = 34;
const LABEL_REACH = 60;
const LABEL_DROP = 6;
const HALF_TURN = 180;

const GRID_LINES = Array.from({ length: 7 }, (_, line) => {
  const at = EDGE + line * GRID;
  return `M${at} 0V${HEIGHT}M0 ${at}H${WIDTH}`;
}).join("");

const START: readonly Point[] = [
  [78, 240],
  [150, 70],
  [292, 240],
];

const MOVES: Readonly<Record<string, Point>> = {
  ArrowDown: [0, STEP],
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
};

/** Whole pixels, so the server and the browser draw the same first frame. */
const round = Math.round;

function clamp([x, y]: Point): Point {
  return [Math.min(WIDTH - EDGE, Math.max(EDGE, x)), Math.min(HEIGHT - EDGE, Math.max(EDGE, y))];
}

/** A corner's angle, and the arc and label that show it, measured between its two sides. */
function readCorner(points: readonly Point[], index: number) {
  const [x, y] = points[index] ?? [0, 0];
  const [nextX, nextY] = points[(index + 1) % points.length] ?? [0, 0];
  const [lastX, lastY] = points[(index + 2) % points.length] ?? [0, 0];
  const from = Math.atan2(nextY - y, nextX - x);
  const to = Math.atan2(lastY - y, lastX - x);
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const middle = from + turn / 2;
  const sweep = turn > 0 ? 1 : 0;

  const reach = (angle: number, distance: number) =>
    [round(x + distance * Math.cos(angle)), round(y + distance * Math.sin(angle))] as const;

  const [labelX, labelY] = reach(middle, LABEL_REACH);

  return {
    arc: `M${x} ${y}L${reach(from, ARC).join(" ")}A${ARC} ${ARC} 0 0 ${sweep} ${reach(to, ARC).join(" ")}Z`,
    degrees: Math.round((Math.abs(turn) * HALF_TURN) / Math.PI),
    label: [labelX, labelY + LABEL_DROP] as const,
    x,
    y,
  };
}

/** A lesson's geometry board, light enough for a page: drag a corner and its angles follow. */
export function PlayableTriangle() {
  const t = useExtracted("homePlay");
  const [points, setPoints] = useState(START);
  const svg = useRef<SVGSVGElement>(null);

  const move = (index: number, to: Point) =>
    setPoints((current) => current.map((point, at) => (at === index ? clamp(to) : point)));

  const readPointer = (event: PointerEvent): Point => {
    const box = svg.current?.getScreenCTM()?.inverse();
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(box);
    return [point.x, point.y];
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const by = MOVES[event.key];
    const point = points[index];

    if (by && point) {
      event.preventDefault();
      move(index, [point[0] + by[0], point[1] + by[1]]);
    }
  };

  return (
    <svg
      aria-label={t("A triangle whose corners you can move")}
      className="st-play-svg"
      ref={svg}
      role="group"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      <path className="st-play-grid" d={GRID_LINES} />
      <path className="st-play-shape" d={`M${points.map((point) => point.join(" ")).join("L")}Z`} />
      {points.map((_, index) => {
        const corner = readCorner(points, index);
        const angle = `${corner.degrees}°`;

        return (
          // oxlint-disable-next-line react/no-array-index-key -- A triangle's corners are its three places.
          <g data-corner={index} key={index}>
            <path className="st-play-arc" d={corner.arc} />
            <text textAnchor="middle" x={corner.label[0]} y={corner.label[1]}>
              {angle}
            </text>
            <circle className="st-play-corner" cx={corner.x} cy={corner.y} r={10} />
            <circle
              aria-label={t("Corner {number}", { number: String(index + 1) })}
              aria-valuemax={HALF_TURN}
              aria-valuemin={0}
              aria-valuenow={corner.degrees}
              aria-valuetext={angle}
              className="st-play-halo"
              cx={corner.x}
              cy={corner.y}
              onKeyDown={(event) => onKeyDown(event, index)}
              // oxlint-disable-next-line zoonk/held-press-control -- A drag has nothing to replay once scripts run.
              onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  move(index, readPointer(event));
                }
              }}
              r={REACH}
              role="slider"
              tabIndex={0}
            />
          </g>
        );
      })}
    </svg>
  );
}
