"use client";

import { type CountedPlace } from "@zoonk/core/lesson-player/playable-lesson";
import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import { ToolHand } from "../../activities/_components/tool-hand";

const toShare = (share: number) => `${String(share * 100)}%`;

/** On the first one, low enough that the thing itself stays in view. */
const HAND_CLASS = "top-3/5 left-3/5";

/**
 * Over the picture, one thing at a time to touch: each touch says the next number, as a child counts with
 * a finger. Whatever order they go in, the numbers go up, and one touched before says its own again.
 */
export function CountedThings({
  count,
  onSay,
}: {
  count: readonly CountedPlace[];
  onSay: (audioUrl: string | null) => void;
}) {
  const [touched, setTouched] = useState<readonly number[]>([]);

  const touch = (thing: number) => {
    const order = touched.includes(thing) ? touched : [...touched, thing];
    setTouched(order);
    onSay(count[order.indexOf(thing)]?.audioUrl ?? null);
  };

  return count.map(({ height, left, top, width }, thing) => {
    const at = touched.indexOf(thing);
    const number = at + 1;

    return (
      <button
        aria-label={at < 0 ? String(thing + 1) : count[at]?.text}
        aria-pressed={at >= 0}
        className={cn(
          "focus-visible:ring-ring/50 absolute rounded-xl transition-colors outline-none focus-visible:ring-3",
          at >= 0 && "bg-viz-accent-soft/40 inset-ring-viz-accent inset-ring-3",
        )}
        key={`${String(left)}-${String(top)}`}
        onClick={() => touch(thing)}
        style={{
          height: toShare(height),
          left: toShare(left),
          top: toShare(top),
          width: toShare(width),
        }}
        type="button"
      >
        {at >= 0 && (
          <span
            aria-hidden="true"
            className="bg-viz-accent text-background absolute bottom-0 left-1/2 grid size-7 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full text-base leading-none font-semibold tabular-nums"
          >
            {number}
          </span>
        )}
        {touched.length === 0 && thing === 0 && <ToolHand className={HAND_CLASS} />}
      </button>
    );
  });
}
