"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { formatMinutes } from "@zoonk/utils/duration";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { TaskActions } from "../_components/task-layout";
import { useAppLocale } from "../_utils/locale";
import { TaskFrame, TaskMainButton } from "../shell/task-frame";
import { useSkillTestName } from "./skill-test-names";
import { type SkillTestView } from "./skill-test-types";

/** Something of ours failed: the time left waits with them, and starts again with their press. */
export function SkillTestPaused({
  exitHref,
  onResume,
  view,
}: {
  exitHref: string;
  /** False when it didn't go through. */
  onResume: () => Promise<boolean>;
  view: SkillTestView;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { level, title } = useSkillTestName()(view);
  const [failures, setFailures] = useState(0);
  const [busy, setBusy] = useState(false);
  const minutes = Math.ceil(((view.secondsLeft ?? 0) * MS_PER_SECOND) / MS_PER_MINUTE);

  const resume = async () => {
    setBusy(true);
    const isResumed = await onResume();
    setBusy(false);
    setFailures((count) => (isResumed ? 0 : count + 1));
  };

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={
        <>
          {failures > 0 && !busy && (
            <AnswersSaveError failures={failures} onRetry={() => void resume()} />
          )}
          <TaskActions>
            <TaskMainButton busy={busy} onClick={() => void resume()}>
              {t({
                description: "Starts a stopped test's clock again, where it was. A button.",
                message: "Go on",
              })}
            </TaskMainButton>
          </TaskActions>
        </>
      }
    >
      <StepCard className="gap-8 pt-4 lg:pt-10">
        <StepHeader className="w-full gap-2">
          <StepTitle className="max-w-full wrap-anywhere">
            {title} <span className="text-muted-foreground">{level}</span>
          </StepTitle>
          <StepDetail>
            {t({
              description:
                "Over the minutes left in a test that a problem on our side interrupted. Nothing they did is lost.",
              message: "We had a problem, so your time stopped.",
            })}
          </StepDetail>
        </StepHeader>
        <div className="flex flex-col gap-1">
          <BigQuantity className="text-7xl leading-none">
            {formatMinutes({ locale, minutes })}
          </BigQuantity>
          <span className="text-muted-foreground text-base">{t("time left")}</span>
        </div>
      </StepCard>
    </TaskFrame>
  );
}
