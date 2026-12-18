import "server-only";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { situationChoicesSchema } from "@zoonk/core/library/simulations/situation-replay";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld } from "@zoonk/core/situations/contract";
import { listExplorations } from "@zoonk/core/situations/list-explorations";
import { listSituationWorlds } from "@zoonk/core/situations/list-situation-worlds";

export type LessonSituations = {
  goalId: string;
  saved: Record<string, SituationChoice[]>;
  worlds: SituationWorld[];
};

/** A lesson with situation screens reopens them on the learner's last runs, in their world. */
export async function loadLessonSituations({
  goalId,
  lesson,
}: {
  goalId: string | null;
  lesson: Pick<PlayableLibraryLesson, "steps"> | null;
}): Promise<LessonSituations | null> {
  const stepIds = (lesson?.steps ?? [])
    .filter((step) => step.kind === "simulation")
    .map((step) => step.id);

  if (!goalId || stepIds.length === 0) {
    return null;
  }

  const [explorations, worlds] = await Promise.all([
    listExplorations({ goalId, stepIds }),
    listSituationWorlds({ goalId }),
  ]);

  const saved = Object.fromEntries(
    (explorations.status === "ready" ? explorations.explorations : []).flatMap(
      ({ stepId, values }) => {
        const choices = situationChoicesSchema.safeParse(values.choices);
        return choices.success ? [[stepId, choices.data]] : [];
      },
    ),
  );

  return { goalId, saved, worlds: worlds.status === "ready" ? worlds.worlds : [] };
}
