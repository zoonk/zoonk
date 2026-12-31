"use client";

import { type DrawingArea, type DrawingShape } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { DrawingStill } from "@zoonk/player/drawings/drawing-still";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";

type TextShape = Extract<DrawingShape, { kind: "text" }>;

const HAS_LETTERS = /\p{L}/u;
/** How far capitals rise over their baseline, as a part of the letters' size. */
const RISE = 0.85;
const LINE = 1.25;
const PERCENT = 100;

/** The words as they were typed, about as wide as they'll be. The ruler has the last word on whether they fit. */
function sayText(shape: TextShape, onPicture: Readonly<Record<string, string>>): TextShape {
  const text = onPicture[shape.text.trim()];

  if (text === undefined) {
    return shape;
  }

  const width = (shape.width * text.length) / Math.max(1, shape.text.length);
  const grown = width - shape.width;
  const start = { end: grown, middle: grown / 2 };
  return { ...shape, text, width, x: shape.x - (shape.anchor ? start[shape.anchor] : 0) };
}

/** What can be said in other words there. A number alone stands where it does for a reason. */
function listWords(drawing: LessonDrawing, picture: number): TextShape[] {
  return (drawing.pictures[picture]?.shapes ?? []).flatMap((index) => {
    const shape = drawing.shapes[index];
    return shape?.kind === "text" && HAS_LETTERS.test(shape.text) ? [shape] : [];
  });
}

function WordField({
  label,
  onClose,
  onSay,
  value,
}: {
  label: string;
  onClose: () => void;
  onSay: (text: string) => void;
  value: string;
}) {
  return (
    <Input
      aria-label={label}
      autoFocus
      className="bg-background absolute top-1/2 left-1/2 w-44 -translate-1/2 text-center"
      defaultValue={value}
      onBlur={(event) => {
        onSay(event.currentTarget.value);
        onClose();
      }}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          onClose();
        }
      }}
    />
  );
}

/** A picture of the lesson, whose words are changed where they stand. */
export function PictureWords({
  alt,
  canEdit,
  drawing,
  hasPlayed = false,
  look,
  onPicture,
  onSay,
  place,
  problems,
}: {
  alt: string;
  canEdit: boolean;
  drawing: LessonDrawing;
  /** As it is once its film has run. */
  hasPlayed?: boolean;
  look?: DrawingArea;
  onPicture: Readonly<Record<string, string>>;
  onSay: (now: string, text: string) => void;
  place: number;
  /** The words, as the picture says them now, that keep the lesson from going live. */
  problems: ReadonlySet<string>;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState<string | null>(null);
  const at = drawing.places[place];
  const picture = (hasPlayed ? at?.film.at(-1)?.picture : undefined) ?? at?.picture ?? 0;

  const said = {
    ...drawing,
    shapes: drawing.shapes.map((shape) =>
      shape.kind === "text" ? sayText(shape, onPicture) : shape,
    ),
  };

  const { height, width } = drawing;

  return (
    <div className="relative w-full max-w-90 max-lg:mx-auto">
      <DrawingStill alt={alt} drawing={said} hasPlayed={hasPlayed} look={look} place={place} />
      {canEdit &&
        listWords(drawing, picture).map((shape) => {
          const now = shape.text.trim();
          const box = sayText(shape, onPicture);
          const key = `${shape.id}:${shape.x}:${shape.y}`;

          return (
            <div
              className={cn("absolute", open === key && "z-10")}
              key={key}
              style={{
                height: `${((shape.size * LINE) / height) * PERCENT}%`,
                left: `${(box.x / width) * PERCENT}%`,
                top: `${((shape.y - shape.size * RISE) / height) * PERCENT}%`,
                width: `${(box.width / width) * PERCENT}%`,
              }}
            >
              {open === key ? (
                <WordField
                  label={t("Words on the picture")}
                  onClose={() => setOpen(null)}
                  onSay={(text) => onSay(now, text)}
                  value={onPicture[now] ?? now}
                />
              ) : (
                <button
                  aria-label={t({
                    description:
                      "[picture-words] A button over words drawn on a lesson's picture, for somebody who edits the lesson. {words} is what they say.",
                    message: "Change “{words}” on the picture",
                    values: { words: onPicture[now] ?? now },
                  })}
                  className={cn(
                    "hit-area focus-visible:ring-ring/50 hover:ring-ring/40 absolute -inset-x-1.5 -inset-y-1 cursor-text rounded-md outline-none hover:ring-2 focus-visible:ring-[3px]",
                    onPicture[now] !== undefined && "ring-ring/40 ring-1",
                    problems.has(now) && "ring-destructive ring-2",
                  )}
                  onClick={() => setOpen(key)}
                  type="button"
                />
              )}
            </div>
          );
        })}
    </div>
  );
}
