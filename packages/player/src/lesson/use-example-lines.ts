"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useCallback, useEffect, useRef, useState } from "react";
import { type LessonPlayerAdapters, type PlayableLibraryLesson } from "./lesson-player-types";

export type ExampleLines = ReadonlyMap<string, string>;

export const NO_EXAMPLE_LINES: ExampleLines = new Map();

async function readLines({
  getExampleLine,
  stepIds,
}: {
  getExampleLine: NonNullable<LessonPlayerAdapters["getExampleLine"]>;
  stepIds: readonly string[];
}): Promise<ExampleLines> {
  const read = await Promise.all(
    stepIds.map(async (stepId) => {
      const { data } = await safeAsync(() => getExampleLine({ stepId }));
      return data?.line ? ([stepId, data.line] as const) : null;
    }),
  );

  return new Map(read.filter((entry) => entry !== null));
}

/**
 * The learner's own examples by step, read when the lesson opens so a screen already has its line
 * when it shows, and again once the lesson's write settles. Start writing only from a learner
 * action; a failed write isn't tried again.
 */
export function useExampleLines({
  adapters,
  steps,
}: {
  adapters: LessonPlayerAdapters;
  steps: PlayableLibraryLesson["steps"];
}): { lines: ExampleLines; write: () => void } {
  const [lines, setLines] = useState(NO_EXAMPLE_LINES);
  const isStartedRef = useRef(false);
  const isWrittenRef = useRef(false);
  const { getExampleLine, requestExampleLine } = adapters;

  const slots = steps
    .filter((step) => step.kind === "explanation" && step.content.exampleLineSlot)
    .map((step) => step.id)
    .join(" ");

  const read = useCallback(
    () =>
      getExampleLine && slots
        ? readLines({ getExampleLine, stepIds: slots.split(" ") })
        : Promise.resolve(NO_EXAMPLE_LINES),
    [getExampleLine, slots],
  );

  useEffect(() => {
    const reading = { isCurrent: true };

    void read().then((ready) => {
      // What the learner shared can change while the lesson is open, so the read after the write wins.
      if (reading.isCurrent && !isWrittenRef.current) {
        setLines(ready);
      }
    });

    return () => {
      reading.isCurrent = false;
    };
  }, [read]);

  const write = useCallback(() => {
    const [first] = slots.split(" ");

    if (isStartedRef.current || !first || !requestExampleLine) {
      return;
    }

    isStartedRef.current = true;

    void safeAsync(() => requestExampleLine({ stepId: first }))
      .then(read)
      .then((written) => {
        isWrittenRef.current = true;
        setLines(written);
      });
  }, [read, requestExampleLine, slots]);

  return { lines, write };
}
