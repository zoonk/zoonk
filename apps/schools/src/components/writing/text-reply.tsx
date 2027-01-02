"use client";

import { type HandIn } from "@zoonk/core/schools/work/see-hand-in";
import { useState } from "react";
import { LevelBars } from "./level-bars";
import { MarkedText, getTone } from "./marked-text";

type Point = NonNullable<HandIn["reply"]>["points"][number];

function PointWords({ point: { criterion, level, reason } }: { point: Point }) {
  return (
    <>
      <span className="flex w-full items-center justify-between gap-4">
        <span className="text-base font-semibold">{criterion}</span>
        {level !== null && <LevelBars level={level} />}
      </span>
      {reason && (
        <span className="text-muted-foreground text-sm leading-5 text-pretty">{reason}</span>
      )}
    </>
  );
}

/** What a teacher made of a text, for the student who wrote it: what works first, and then their own words. */
export function TextReply({
  isInBox = false,
  prompt,
  reply: { points, text },
}: {
  /** They're changing the same text in the box under this, so here it's only for the passages marked in it. */
  isInBox?: boolean;
  /** What was asked, over what they wrote. Left out where the page asks it again itself. */
  prompt?: string;
  reply: NonNullable<HandIn["reply"]>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  const marks = points.flatMap(({ criterion, id, level, span }) =>
    span ? [{ id, label: criterion, span, tone: getTone(level) }] : [],
  );

  const shown = isInBox && marks.length === 0 ? "" : text;

  return (
    <div className="flex flex-col gap-8">
      <ul className="max-w-column divide-y">
        {points.map((point) => (
          <li key={point.id}>
            {point.span ? (
              <button
                aria-pressed={openId === point.id}
                className="focus-visible:ring-ring/50 flex w-full flex-col gap-1 rounded-lg py-4 text-start outline-none focus-visible:ring-[3px]"
                onClick={() => setOpenId(openId === point.id ? null : point.id)}
                type="button"
              >
                <PointWords point={point} />
              </button>
            ) : (
              <div className="flex flex-col gap-1 py-4">
                <PointWords point={point} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {(prompt || shown) && (
        <div className="flex flex-col gap-3">
          {prompt && (
            <p className="max-w-column text-base font-semibold text-pretty wrap-anywhere whitespace-pre-line">
              {prompt}
            </p>
          )}
          <MarkedText marks={marks} onOpen={setOpenId} openId={openId} text={shown} />
        </div>
      )}
    </div>
  );
}
