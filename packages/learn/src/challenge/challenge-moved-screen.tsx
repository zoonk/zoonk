"use client";

import { Button } from "@zoonk/ui/components/button";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { TaskActions } from "../_components/task-layout";
import { useFormatIsoDate } from "../_utils/iso-date";
import { TaskFrame, TaskMainLink } from "../shell/task-frame";
import { useChallengeScreen } from "./challenge-context";
import { useMoveFailed } from "./challenge-move-failed";

export function ChallengeMovedScreen({ changeId }: { changeId: string }) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const { challenge, hrefs, move } = useChallengeScreen();
  const moveFailed = useMoveFailed();
  const date = challenge.date ?? challenge.today;

  return (
    <TaskFrame
      exitHref={hrefs.exit}
      footer={
        <TaskActions>
          <Button
            busy={move.pending}
            className="shrink-0"
            icon={<Undo2Icon aria-hidden="true" />}
            onClick={() => void move.undo(changeId)}
            size="xl"
            variant="outline"
          >
            {t("Undo")}
          </Button>
          <TaskMainLink href={hrefs.exit}>{t("Today")}</TaskMainLink>
        </TaskActions>
      }
      footerNote={moveFailed}
    >
      <StepCard role="status">
        <StepHeader>
          <StepTitle>
            {t("Moved to {date}", { date: formatDate(date, "sentence", { weekday: true }) })}
          </StepTitle>
          <StepDetail>{t("Your plan moved later lessons to make room for it.")}</StepDetail>
        </StepHeader>
      </StepCard>
    </TaskFrame>
  );
}
