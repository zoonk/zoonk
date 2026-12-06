"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { FinishReady } from "@zoonk/learn/_components/finish-ready";
import {
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { useExtracted } from "next-intl";

/** Saved answers can resume at the end, but finishing may start memory work and needs a new tap. */
export function LessonCompletionReady({ onFinish }: { onFinish: () => void }) {
  const t = useExtracted();

  return (
    <>
      <TaskBody>
        <FinishReady />
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          <EnterButton onClick={onFinish}>
            <TaskActionLabel>
              {t({
                description:
                  "[finish-button] Completes an activity, submits answers, or closes the summary.",
                message: "Finish",
              })}
            </TaskActionLabel>
          </EnterButton>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}
