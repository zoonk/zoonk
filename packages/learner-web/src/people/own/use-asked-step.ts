"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

/** What a step of theirs somewhere else can ask this page to open: `/page?do=line`. */
export type AskedStep = "line" | "photo" | "publish" | "work";

const STEPS: Readonly<Record<string, AskedStep>> = {
  line: "line",
  photo: "photo",
  publish: "publish",
  work: "work",
};

/**
 * Calls `onAsked` with the step in the address, once for each time somebody comes for one: the
 * router keeps the page they left, so the same page is asked again.
 */
export function useAskedStep(onAsked: (step: AskedStep) => void) {
  const asked = useSearchParams().get("do");
  const [answered, setAnswered] = useState<string | null>(null);

  if (asked !== answered) {
    setAnswered(asked);
    const step = asked && STEPS[asked];

    if (step) {
      onAsked(step);
    }
  }
}
