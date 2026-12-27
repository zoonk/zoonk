import "server-only";
import { type CheckedVersion, toScreensToSave } from "../../lessons/_utils/checked-version";
import { stageLessonVersion } from "../../lessons/_utils/save-lesson-content";
import { type PublishedDraftState, keepPictures, loadVersionSteps } from "./published-versions";

/** Whether the staged version is this draft, saved by an earlier try of the same step. */
export async function isStagedFrom({
  state,
  version,
}: {
  state: PublishedDraftState;
  version: number;
}): Promise<boolean> {
  const steps = await loadVersionSteps({ lessonId: state.context.lessonId, version });
  const runIds = new Set(state.version.provenanceByScreen.map(({ runId }) => runId));
  return steps.every(({ runId }) => runIds.has(runId));
}

export async function stageFixedVersion({
  checked,
  state,
}: {
  checked: Extract<CheckedVersion, { status: "passed" }>;
  state: PublishedDraftState;
}) {
  const { context, inputs, repairBase, replaces } = state;

  const { lesson } = checked.version;
  const previous = await loadVersionSteps({ lessonId: context.lessonId, version: replaces });

  const screens = toScreensToSave({ inputs, screens: checked.screens, version: checked.version });

  const version = await stageLessonVersion({
    language: inputs.language,
    lessonId: context.lessonId,
    repairBase,
    replaces,
    screens: keepPictures({ previous, screens }),
    summary: lesson.summary,
  });

  return version === null
    ? { status: "replaced" as const }
    : { lesson, savedAt: Date.now(), status: "republished" as const, version };
}
