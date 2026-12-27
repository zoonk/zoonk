import bikeGears from "@zoonk/core/fixtures/drawn-lessons/marchas-da-bicicleta.json";
import crase from "@zoonk/core/fixtures/drawn-lessons/quando-usar-crase.json";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "@zoonk/core/lesson-player/playable-lesson";
import { lessonDrawingSchema } from "@zoonk/core/library/drawings/lesson-drawing";
import { type LessonMap } from "@zoonk/core/library/lessons/lesson-map";
import { stepMarksSchema } from "@zoonk/core/library/marks/step-marks-contract";
import { type PreviewEntry, entry } from "./preview-entry";
import { buildLesson } from "./preview-lesson";
import { activityStep, contentStep, explanationStep } from "./preview-steps";

/** A lesson as the API sends it, saved as JSON. */
type SavedLesson = Pick<PlayableLibraryLesson, "id" | "language" | "title"> & {
  drawing: unknown;
  steps: readonly { content: object; id: string; kind: string; marks: unknown }[];
  summary: Omit<LessonMap, "shape">;
};

function toStep({ content, id, kind, marks }: SavedLesson["steps"][number]): PlayableLibraryStep {
  const options = { id, marks: stepMarksSchema.parse(marks) };

  if (kind === "hook") {
    return contentStep("hook", { content, ...options });
  }

  return "template" in content && typeof content.template === "string"
    ? activityStep({ content: { ...content, template: content.template }, ...options })
    : explanationStep(content, options);
}

/** @internal Browser tests play the same lessons. */
export function drawnLesson(saved: SavedLesson): PlayableLibraryLesson {
  const { id, language, steps, title } = saved;

  return buildLesson(
    steps.map((step) => toStep(step)),
    {
      drawing: lessonDrawingSchema.parse(saved.drawing),
      id,
      language,
      summary: { ...saved.summary, shape: "hub" },
      title,
    },
  );
}

/** Opens on one of the lesson's screens and plays on from there. */
function drawnEntry({
  at = 0,
  id,
  label,
  saved,
}: {
  at?: number;
  id: string;
  label: string;
  saved: SavedLesson;
}): PreviewEntry {
  const { drawing, language, steps, summary, title } = drawnLesson(saved);
  const [first, ...next] = steps.slice(at);

  if (!first) {
    throw new Error(`${title} has no screen ${String(at)}`);
  }

  return entry({
    group: "Drawn lessons",
    id: `drawn-${id}`,
    label,
    lesson: { drawing, language, summary, title },
    next: () => next,
    screen: () => first,
  });
}

export const drawnEntries: readonly PreviewEntry[] = [
  drawnEntry({ id: "gears", label: "Why bikes have gears", saved: bikeGears }),
  drawnEntry({ id: "crase", label: "When to use crase", saved: crase }),
  drawnEntry({ at: 1, id: "uses", label: "What it's for", saved: bikeGears }),
  drawnEntry({ at: 2, id: "still", label: "The drawing, still", saved: bikeGears }),
  drawnEntry({ at: 5, id: "watch", label: "Press and watch", saved: bikeGears }),
  drawnEntry({ at: 9, id: "try", label: "Try it", saved: bikeGears }),
  drawnEntry({ at: 11, id: "surprise", label: "A surprise", saved: bikeGears }),
  drawnEntry({ at: 13, id: "board", label: "Situations on their endings", saved: bikeGears }),
];
