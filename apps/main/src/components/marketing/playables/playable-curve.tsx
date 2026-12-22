"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";

const RIGHT_ANGLE = 90;
const START_ANGLE = 56;
const HIGHEST = 52;
const LEFT = 62;
const RIGHT = 456;
const GROUND = 172;
const RISE = 2.35;
const HEIGHTS = [0, 20, 40, 60] as const;
const DRAWN_EVERY = 2;

function getHeight(angle: number): number {
  return Math.sin((2 * angle * Math.PI) / (2 * RIGHT_ANGLE)) * HIGHEST;
}

function getSpot(angle: number) {
  return {
    x: Math.round(LEFT + (angle / RIGHT_ANGLE) * (RIGHT - LEFT)),
    y: Math.round(GROUND - getHeight(angle) * RISE),
  };
}

const CURVE = Array.from({ length: RIGHT_ANGLE / DRAWN_EVERY + 1 }, (_, step) => {
  const { x, y } = getSpot(step * DRAWN_EVERY);
  return `${step === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
}).join("");

/** A lesson's formula you can move: the angle of a throw, and how far it lands. */
export function PlayableCurve() {
  const t = useExtracted("homePlay");
  const [angle, setAngle] = useState(START_ANGLE);
  const spot = getSpot(angle);
  const distance = `${Math.round(getHeight(angle))} m`;

  return (
    <div className="st-play-curve">
      <svg aria-hidden="true" className="st-play-svg" viewBox="0 0 480 200">
        {HEIGHTS.map((height) => (
          <g key={height}>
            <path className="st-play-grid" d={`M${LEFT} ${GROUND - height * RISE}H${RIGHT}`} />
            <text className="st-play-axis" textAnchor="end" x={50} y={GROUND - height * RISE + 5}>
              {`${height} m`}
            </text>
          </g>
        ))}
        <path className="st-play-area" d={`${CURVE}Z`} />
        <path className="st-play-line" d={CURVE} />
        <path className="st-play-guide" d={`M${spot.x} ${GROUND}V${spot.y}H${LEFT}`} />
        <circle className="st-play-spot" cx={spot.x} cy={spot.y} r={9} />
        <text className="st-play-value" textAnchor="middle" x={spot.x} y={spot.y - 18}>
          {distance}
        </text>
      </svg>
      <input
        aria-label={t({
          description:
            "Names a slider on the home page that changes the angle of a throw and draws how far it goes.",
          message: "Angle of the throw",
        })}
        aria-valuetext={`${angle}°, ${distance}`}
        className="st-range st-play-range"
        max={RIGHT_ANGLE}
        min={0}
        onChange={(event) => setAngle(event.target.valueAsNumber)}
        type="range"
        value={angle}
      />
    </div>
  );
}
