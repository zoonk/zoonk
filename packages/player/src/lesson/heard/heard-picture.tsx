"use client";

import {
  DRAWN_PICTURE_SIZE,
  PICTURE_BOX_CLASS,
  pictureBoxStyle,
} from "@zoonk/learn/_components/picture-box";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useState } from "react";
import { LessonStepImage } from "../_components/lesson-step-image";

const TRY_AGAIN_MS = 4000;

/**
 * A child can't ask for a picture that didn't come, so it's asked for again by itself. Until it's here, an
 * answer says in its place what the voice calls it.
 */
export function HeardPicture({
  className,
  word,
  ...props
}: Omit<React.ComponentProps<typeof LessonStepImage>, "onFail"> & { word?: string }) {
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    if (!isMissing) {
      return;
    }

    const timer = setTimeout(() => setIsMissing(false), TRY_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [isMissing]);

  if (!isMissing) {
    return <LessonStepImage {...props} className={className} onFail={() => setIsMissing(true)} />;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted/50 grid place-items-center p-2 text-center text-base leading-snug wrap-anywhere",
        PICTURE_BOX_CLASS,
        className,
      )}
      data-slot="heard-picture-missing"
      style={pictureBoxStyle(DRAWN_PICTURE_SIZE[props.kind ?? "scene"])}
    >
      {word}
    </span>
  );
}
