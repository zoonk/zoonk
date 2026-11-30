import "server-only";
import { readSavedStepMarks } from "../../marks/step-marks";
import { getStepImageRequest } from "../../media/_utils/step-image-request";
import { type LessonActivitiesDraft } from "../add-lesson-activities";

type ScreenEntry = Extract<
  LessonActivitiesDraft,
  { status: "drafted" }
>["setScreens"]["screens"][number];

type Step = { id: string; marks: unknown; skillId: string | null };

/** The fix's screens: every live screen kept as it is, and each kept activity in its place. */
export function toFixScreens({
  kept,
  steps,
}: {
  kept: ReadonlyMap<number, object>;
  steps: readonly Step[];
}): ScreenEntry[] {
  return steps.map((step, index) => {
    const content = kept.get(index);

    if (!content) {
      return { id: step.id };
    }

    // A new picture is drawn at proposal only when the screen asks for it.
    const image = getStepImageRequest({ content, kind: "activity" });

    return {
      content,
      idea: readSavedStepMarks(step.marks)?.ideaIndex ?? null,
      kind: "activity",
      ...(image
        ? {
            picture: {
              alt: image.alt,
              prompt: image.prompt,
              ...(image.parts ? { parts: image.parts } : {}),
            },
          }
        : {}),
      ...(step.skillId ? { skillId: step.skillId } : {}),
    };
  });
}
