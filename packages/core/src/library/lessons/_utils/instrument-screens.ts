import {
  type LessonSpec,
  getInstrumentScreens,
  toReadingSpec,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";

function carriesInstrument({
  index,
  lesson,
  spec,
}: {
  index: number;
  lesson: WrittenLesson;
  spec: LessonSpec;
}): boolean {
  const planned = spec.screens[index];
  const written = lesson.screens[index];

  if (planned?.kind === "wayBack") {
    const decision = planned.decision ?? null;
    return decision !== null && carriesInstrument({ index: decision, lesson, spec });
  }

  if (planned?.kind === "explanation") {
    return written?.kind === "explanation" && written.explore !== null;
  }

  return written?.kind === "activity";
}

/**
 * The plan as the lesson was written: an instrument screen the lesson carries keeps its template,
 * and one it doesn't (not written yet, or dropped for failing its proofs) is its reading screen.
 */
export function toWrittenSpec({
  lesson,
  spec,
}: {
  lesson: WrittenLesson;
  spec: LessonSpec;
}): LessonSpec {
  const reading = toReadingSpec(spec);
  const instruments = new Set(getInstrumentScreens(spec));

  return {
    ...spec,
    screens: spec.screens.map((screen, index) =>
      instruments.has(index) && !carriesInstrument({ index, lesson, spec })
        ? (reading.screens[index] ?? screen)
        : screen,
    ),
  };
}
