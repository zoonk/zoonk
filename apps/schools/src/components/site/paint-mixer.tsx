"use client";

import { CheckIcon } from "lucide-react";
import { useState } from "react";

const SMALL = { blue: 2, yellow: 3 };
const BLUE = 8;
const START = 5;
const MOST = 16;
const RIGHT = (BLUE * SMALL.yellow) / SMALL.blue;
const PERCENT = 100;

/** Blue and yellow through green, as paint goes. */
function mix({ blue, yellow }: { blue: number; yellow: number }): string {
  const share = Math.round((yellow / (blue + yellow)) * PERCENT);
  return `color-mix(in oklch, var(--mixer-yellow) ${share}%, var(--mixer-blue))`;
}

function Cups({ color, count }: { color: "blue" | "yellow"; count: number }) {
  return (
    <span aria-hidden="true" className="schools-cups" data-color={color}>
      {Array.from({ length: count }, (_, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- Cups have nothing but their place.
        <i key={index} />
      ))}
    </span>
  );
}

function Batch({ blue, label, yellow }: { blue: number; label: string; yellow: number }) {
  return (
    <div className="schools-batch">
      <span
        aria-label={label}
        className="schools-paint"
        role="img"
        style={{ backgroundColor: mix({ blue, yellow }) }}
      />
      <Cups color="blue" count={blue} />
      <Cups color="yellow" count={yellow} />
    </div>
  );
}

/** The lesson of the page's pictures, to try: add yellow until a bigger batch is the same green. */
export function PaintMixer({
  words,
}: {
  words: {
    /** Names the slider. */
    add: string;
    /** Names the small batch, for people who can't see it. */
    asked: string;
    /** Names the batch the visitor mixes. */
    mixed: string;
    /** Why it's right, once it is. */
    right: string;
  };
}) {
  const [yellow, setYellow] = useState(START);
  const isRight = yellow === RIGHT;

  return (
    <div className="schools-mixer">
      <div className="schools-batches">
        <Batch {...SMALL} label={words.asked} />
        <Batch blue={BLUE} label={words.mixed} yellow={yellow} />
      </div>
      <input
        aria-label={words.add}
        className="st-range"
        max={MOST}
        min={1}
        onChange={(event) => setYellow(event.target.valueAsNumber)}
        type="range"
        value={yellow}
      />
      <p aria-live="polite" className="schools-mixer-why">
        {isRight && (
          <>
            <CheckIcon aria-hidden="true" />
            {words.right}
          </>
        )}
      </p>
    </div>
  );
}
