"use client";

import { type LessonCover } from "@zoonk/core/brands/lessons/company-course";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { cn } from "@zoonk/ui/lib/utils";
import { StillPicture } from "./still-picture";

/** A drawing's file is this wide at most. */
const DRAWING_WIDTH = 256;

/**
 * The small square beside a company's lesson, which helps to find it again: a drawing, or the
 * lesson's own photo.
 */
export function LessonCoverPicture({
  className,
  cover: { drawing, picture },
  width,
}: {
  /** With its size. */
  className: string;
  cover: LessonCover;
  /** At its largest, in CSS pixels. */
  width: number;
}) {
  return picture ? (
    <StillPicture
      className={cn("rounded-lg", className)}
      picture={picture}
      ratio={1}
      widths={{ computer: width, phone: width }}
    />
  ) : (
    <span className={cn("grid shrink-0 *:size-full", className)} data-slot="lesson-cover">
      <LessonPicture picture={drawing} size={DRAWING_WIDTH} sizes={`${String(width)}px`} />
    </span>
  );
}
