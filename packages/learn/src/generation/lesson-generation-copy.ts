"use client";

import { useExtracted } from "next-intl";
import { type KindCopy } from "./generation-copy-types";

export function useLessonCopy(): KindCopy<"lesson"> {
  const t = useExtracted();

  return {
    name: t("Writing your lesson"),
    phases: {
      draw: {
        label: t({
          description:
            'A step Zoonk shows while it prepares a lesson, saying what it is doing, like "Planning the lesson" and "Writing the lesson" before it.',
          message: "Drawing the pictures",
        }),
      },
      mark: {
        label: t({
          description:
            'A step Zoonk shows while it prepares a lesson, saying what it is doing, like "Planning the lesson" and "Writing the lesson" before it. "Ideas" are the lesson map\'s ideas, as in "Idea 2 of 4".',
          message: "Highlighting the key ideas",
        }),
      },
      plan: { label: t("Planning the lesson") },
      write: { label: t("Writing the lesson") },
    },
  };
}
