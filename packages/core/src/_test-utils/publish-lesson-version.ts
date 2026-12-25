import { type Step } from "@zoonk/db";
import {
  publishStagedLessonVersion,
  stageLessonVersion,
} from "../library/lessons/_utils/save-lesson-content";

/** Publishes a background fix's second version of a lesson. */
export async function republishLesson({
  language,
  lessonId,
  steps,
}: {
  language: string;
  lessonId: string;
  steps: readonly Pick<Step, "content" | "kind" | "skillId">[];
}): Promise<number> {
  const staged = await stageLessonVersion({
    language,
    lessonId,
    replaces: 1,
    screens: steps.map((step) => ({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A stored step's content is always an object.
      content: step.content as object,
      kind: step.kind,
      mathItem: null,
      provenance: {
        generatedAt: new Date(),
        model: "fix",
        promptVersion: "fix",
        runId: "fix",
        sources: [],
      },
      skillId: step.skillId,
    })),
    summary: { ideas: [{ text: "A fixed idea." }], shape: "hub" },
  });

  const version =
    staged === null ? null : await publishStagedLessonVersion({ lessonId, version: staged });

  if (version === null) {
    throw new Error("Expected the fix to publish");
  }

  return version;
}
