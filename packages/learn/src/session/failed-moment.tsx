"use client";

import { useExtracted } from "next-intl";
import { EnterButton } from "../_components/enter-button";
import { AnswersSaveError } from "../_components/save-error";
import { TaskActionBar, TaskActions, TaskBody } from "../_components/task-layout";
import { focusWhenLost } from "../_utils/is-focus-lost";
import { MomentHeader } from "./moment-header";

export function FailedMoment({
  failures,
  message,
  onReconnect,
  onRetry,
  title,
}: {
  failures: number;
  message?: string;
  onReconnect?: () => void;
  onRetry: () => void;
  title?: string;
}) {
  const t = useExtracted();

  return (
    <>
      <TaskBody data-slot="failed-moment">
        <MomentHeader title={title ?? t("Your lesson isn't saved yet")}>
          <AnswersSaveError failures={failures} message={message} onReconnect={onReconnect} />
        </MomentHeader>
      </TaskBody>

      <TaskActionBar>
        <TaskActions>
          <EnterButton onClick={onRetry} ref={focusWhenLost}>
            {t("Try again")}
          </EnterButton>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}
