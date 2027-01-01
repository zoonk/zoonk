"use client";

import { type PlayableVoice } from "@zoonk/core/lesson-player/playable-lesson";
import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import { ToolHand } from "../../activities/_components/tool-hand";

type CountedPlace = NonNullable<PlayableVoice["count"]>[number];

const toShare = (share: number) => `${String(share * 100)}%`;

function toPlace({ height, left, top, width }: CountedPlace) {
  return { height: toShare(height), left: toShare(left), top: toShare(top), width: toShare(width) };
}

/*
 * Sizes only a counted picture has are written here: every learner's page waits for the app's stylesheet, and
 * most never count anything.
 */

/** On the first one, low enough that the thing itself stays in view. */
const HAND_PLACE = { left: "60%", top: "60%" };

/** Half over the thing's lower edge, as large as the thing leaves room for. */
const NUMBER_SIZE = {
  fontSize: "clamp(0.625rem, 25cqh, 1rem)",
  height: "40%",
  maxHeight: "1.75rem",
  minHeight: "1rem",
  translate: "-50% 50%",
};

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
            {showsHand && touched.length === 0 && thing === 0 && <ToolHand style={HAND_PLACE} />}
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
              <span
                className="absolute bottom-0 left-1/2 grid aspect-square place-items-center rounded-full bg-teal-700 leading-none font-semibold text-white tabular-nums"
                style={NUMBER_SIZE}
              >
                {order + 1}
              </span>
            </span>
          )
        );
      })}
    </>
  );
}
