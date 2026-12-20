import { type Goal, type StudySessionBlock } from "@zoonk/db";
import { type WritingSupplyInput } from "../../library/items/writing-prompt-pool";
import { type PathItem } from "../../plans/path/path-item";
import { type BlockPayload } from "../../sessions/block-payload";
import { type PathFacts, type ReadBlueprint } from "./path-facts";

export type StopBlockData = Pick<StudySessionBlock, "canDo" | "kind" | "lessonId"> &
  Partial<Pick<StudySessionBlock, "mistakesPlanId" | "mistakesStage">> & {
    estimatedMinutes: number;
    payload: BlockPayload;
  };

export type StopBlockPlan =
  | {
      block: StopBlockData;
      /** A language goal's call starts on its own screen, so its block waits there. */
      starts: boolean;
      status: "ready";
    }
  | { input: WritingSupplyInput; status: "essayNotWritten" }
  | { lessonId: string; status: "lessonNotWritten" }
  /** Nothing to ask yet: the stop stays due until its questions are written or the learner skips it. */
  | { questions: number; skillIds: string[]; status: "questionsNotWritten" }
  | { status: "gone" };

export type StopInput = {
  afterWriting?: boolean;
  asPractice?: boolean;
  facts: PathFacts;
  goal: Goal;
  now: Date;
  readBlueprint?: ReadBlueprint;
};

/** The block's lessons the learner studied or already knew, else the ones it plans: a skipped one is never asked about. */
export function getAskedLessonIds(lessons: readonly PathItem[]): string[] {
  const kept = lessons.filter((item) => item.lessonId && item.status !== "skipped");
  const over = kept.filter((item) => item.status !== "todo");

  return (over.length > 0 ? over : kept).flatMap((item) => item.lessonId ?? []);
}
