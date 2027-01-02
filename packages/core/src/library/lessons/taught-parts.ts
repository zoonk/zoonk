import "server-only";
import { type PartVerdict } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { judgeTaughtParts } from "@zoonk/ai/tasks/schools/judge-taught-parts";
import { describeDrawing } from "../drawings/drawing-sheet";
import { type LessonRun } from "../drawings/lesson-run";
import { recordDrawing } from "../drawings/program/record-drawing";

export type TaughtParts = {
  /** What's missing, in words its writer can follow. Empty when every part is taught. */
  untaught: string[];
  /** Kept with the published lesson, as the proof of what it teaches. */
  verdicts: PartVerdict[];
};

/** Internal workflow bridge: whether the lesson teaches each part of the curriculum it owes. Null when it owes none. */
export async function judgeLessonParts({
  lesson,
  program,
  run: { analytics, brief },
}: {
  lesson: unknown;
  /** The drawing's, when it's taught on one. */
  program?: string;
  run: LessonRun;
}): Promise<TaughtParts | null> {
  const { curriculum, language, stage = null } = brief;

  if (!curriculum) {
    return null;
  }

  const { data, provenance } = await judgeTaughtParts({
    analytics,
    curriculum,
    drawing: program && describeDrawing(program, await recordDrawing(program)),
    language,
    lesson,
    stage,
  });

  const judged = curriculum.parts.map(({ asks }, part) => ({
    answer: data.parts.find((entry) => entry.part === part + 1),
    asks,
    part,
  }));

  return {
    // A part the reader said nothing about has no proof, so it counts as not taught.
    untaught: judged.flatMap(({ answer, asks }) =>
      answer?.isTaught
        ? []
        : [
            `the lesson doesn't teach “${asks}”, which the curriculum asks of it. ${answer?.fix ?? "Show it on a screen, and have them do it on a try or on the last question."}`,
          ],
    ),
    verdicts: judged.map(({ answer, part }) => ({
      isTaught: Boolean(answer?.isTaught),
      model: provenance.model,
      part,
    })),
  };
}
