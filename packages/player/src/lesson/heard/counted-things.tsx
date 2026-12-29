"use client";

import { type CountedPlace } from "@zoonk/core/lesson-player/playable-lesson";
import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import { ToolHand } from "../../activities/_components/tool-hand";

const toShare = (share: number) => `${String(share * 100)}%`;

function toPlace({ height, left, top, width }: CountedPlace) {
  return { height: toShare(height), left: toShare(left), top: toShare(top), width: toShare(width) };
}

/** On the first one, low enough that the thing itself stays in view. */
const HAND_CLASS = "top-3/5 left-3/5";

/**
 * Over the picture, one thing at a time to touch: each touch says the next number, as a child counts with
 * a finger. Whatever order they go in, the numbers go up, and one touched before says its own again.
 */
export function CountedThings({
  count,
  onSay,
  showsHand,
}: {
  count: readonly CountedPlace[];
  onSay: (audioUrl: string | null) => void;
  /** Where to start, until the first touch. */
  showsHand: boolean;
}) {
  const [touched, setTouched] = useState<readonly number[]>([]);

  const touch = (thing: number) => {
    const order = touched.includes(thing) ? touched : [...touched, thing];
    setTouched(order);
    onSay(count[order.indexOf(thing)]?.audioUrl ?? null);
  };

  // The picture is white in the dark theme too, so what's drawn on it keeps one color.
  return (
    <>
      {count.map((place, thing) => {
        const isCounted = touched.includes(thing);

        return (
          <button
            aria-label={isCounted ? count[touched.indexOf(thing)]?.text : String(thing + 1)}
            aria-pressed={isCounted}
            className={cn(
              "focus-visible:ring-ring/50 absolute rounded-xl outline-none focus-visible:ring-3",
              isCounted && "inset-ring-3 inset-ring-teal-700",
            )}
            key={`${String(place.left)}-${String(place.top)}`}
            onClick={() => touch(thing)}
            style={toPlace(place)}
            type="button"
          >
            {showsHand && touched.length === 0 && thing === 0 && (
              <ToolHand className={HAND_CLASS} />
            )}
          </button>
        );
      })}
      {/* Over every ring, so the row below never covers a number. */}
      {touched.map((thing, order) => {
        const place = count[thing];

        return (
          place && (
            <span
              aria-hidden="true"
              className="@container-size pointer-events-none absolute"
              key={thing}
              style={toPlace(place)}
            >
              <span className="absolute bottom-0 left-1/2 grid aspect-square h-2/5 max-h-7 min-h-4 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full bg-teal-700 text-[clamp(0.625rem,25cqh,1rem)] leading-none font-semibold text-white tabular-nums">
                {order + 1}
              </span>
            </span>
          )
        );
      })}
    </>
  );
}
