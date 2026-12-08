"use client";

import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
  QuestionSecondAction,
} from "@zoonk/learn/_components/question-actions";
import { Stage } from "@zoonk/learn/_components/stage";
import { StepDots } from "@zoonk/learn/_components/step-dots";
import { TaskActionBar } from "@zoonk/learn/_components/task-layout";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { ADAPTERS } from "../../design/moments/celebration-specimens";

export type StageShot = {
  /** `start` is Up next. */
  align?: "center" | "start";
  /** The main action's own word. */
  action?: string;
  body: React.ReactNode;
  /** The main action's word, where it isn't Continue. */
  finish?: boolean;
  /** The bar's quiet second choice. */
  second?: string;
};

/**
 * A story screen as a screen composes it: the frame fits the window, the story's dots in the
 * header's middle, the stage between, and a bar whose way back is disabled on the first screen
 * rather than left out.
 */
export function StageScreen({
  current,
  onBack,
  onContinue,
  shot,
  total,
}: {
  current: number;
  onBack?: () => void;
  onContinue?: () => void;
  shot: StageShot;
  total: number;
}) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <TaskFrame
        bar={
          <TaskActionBar>
            <QuestionActions
              back={<QuestionBack disabled={current === 0} onClick={onBack} />}
              secondary={shot.second && <QuestionSecondAction>{shot.second}</QuestionSecondAction>}
            >
              <QuestionMainAction action={shot.finish ? "finish" : "continue"} onPress={onContinue}>
                {shot.action}
              </QuestionMainAction>
            </QuestionActions>
          </TaskActionBar>
        }
        exitHref="/kit"
        fit="always"
        headerTitle={total > 1 ? <StepDots current={current} total={total} /> : null}
      >
        <Stage align={shot.align}>{shot.body}</Stage>
      </TaskFrame>
    </LearnProvider>
  );
}
