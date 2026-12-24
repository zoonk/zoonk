import { practiceDraftSchema } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type LessonPracticeRenderer } from "@zoonk/learn/mistakes/mistake-practice-run";
import { useRef, useState } from "react";
import { type LessonPlayerAnswer } from "./lesson-player-types";

type Props = Parameters<LessonPracticeRenderer>[0];

export function useNotebookWork({ draft, lesson, onAnswer, savePlace }: Props) {
  const current = useRef(draft);
  const [kept, setKept] = useState(draft);

  /** `waits`: more edits follow in a row, so the server gets them with the next one that doesn't. */
  function save(change: Partial<NonNullable<Props["draft"]>>, waits = false) {
    if (lesson.step.kind !== "activity" || !lesson.step.content.practice) {
      return;
    }

    const before = current.current;

    const parsed = practiceDraftSchema.safeParse({
      answer: null,
      shown: 0,
      work: {},
      ...before,
      ...change,
      revision: (before?.revision ?? 0) + 1,
    });

    if (parsed.success) {
      current.current = parsed.data;
      setKept(parsed.data);

      if (!waits) {
        savePlace?.(parsed.data);
      }
    }
  }

  return {
    editPractice: (_stepId: string, key: string, value: string, waits?: boolean) =>
      save({ work: { ...current.current?.work, [key]: value } }, waits),
    hint: (shown: number) => save({ shown }),
    resumedPlace: kept
      ? {
          atMap: false,
          draft: kept,
          examples: [],
          guesses: [],
          missing: [],
          round: 0,
          samples: [],
          stepId: lesson.step.id,
          view: "exercise" as const,
        }
      : undefined,
    select: (next: LessonPlayerAnswer | null) => {
      if (next?.kind === "hook") {
        return;
      }

      if (!next || (next.kind === "activity" && next.answer.kind !== "revealed")) {
        save({ answer: next?.answer ?? null });
      }

      onAnswer(next);
    },
  };
}
