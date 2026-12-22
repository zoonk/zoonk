import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { type LessonScreen } from "../../lesson/lesson-player-screen";
import { type PlayWork, playWorkSchema } from "./play-work";

/** Where a practice's draft keeps the set. */
export const PLAY_WORK_KEY = "set";

export function readPlayWork(work: Record<string, string> | undefined): PlayWork | null {
  const parsed = playWorkSchema.safeParse(parseJsonOrNull(work?.[PLAY_WORK_KEY] ?? "null"));
  return parsed.success ? parsed.data : null;
}

/** One segment per part, as the header counts them. */
export function partSegments({
  current,
  parts,
}: Pick<PlayScore, "parts"> & { current: number }): TaskSegment[] {
  return parts.map((_, index) => {
    if (index === current) {
      return "current";
    }

    return index < current ? "done" : "ahead";
  });
}

export type PlayStep = { content: ActivityStepContent; score: PlayScore; stepId: string };

export function getPlayStep({ step }: Pick<LessonScreen, "step">): PlayStep | null {
  return step?.kind === "activity" && step.content.template === "play" && step.score
    ? { content: step.content, score: step.score, stepId: step.id }
    : null;
}
