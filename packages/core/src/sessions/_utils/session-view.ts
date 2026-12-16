import { type StudySessionBlock } from "@zoonk/db";
import { type z } from "zod";
import { withTileWords } from "../../player/contracts/prepare-lesson-data";
import { type SayItLesson } from "../block-payload";
import { type studyBlockSchema } from "../block-view-contract";
import { toBlockView } from "./block-view";

export type StudyBlockView = z.infer<typeof studyBlockSchema>;

export function toStudyBlockView(
  input: Omit<Parameters<typeof toBlockView>[0], "block"> & { block: StudySessionBlock },
): StudyBlockView {
  return { ...toBlockView(input), id: input.block.id };
}

export function toSayItLessonView(lesson: SayItLesson): SayItLesson {
  const { step } = lesson;

  const shown = step.listening
    ? { ...step, listening: withTileWords({ exercise: step.listening, lesson }) }
    : step;

  return { ...lesson, step: shown };
}
