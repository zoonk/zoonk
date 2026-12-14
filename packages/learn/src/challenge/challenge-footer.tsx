"use client";

import { useExtracted } from "next-intl";
import { HelpLimitWords, LimitMainAction, useLiveLimit } from "../_components/help-limit-notice";
import { ChangeSaveError } from "../_components/save-error";
import { StatusRegion } from "../_components/status-region";
import { SubscribeMainAction } from "../_components/subscribe-gate";
import { TaskActions } from "../_components/task-layout";
import { ChallengeCallGate } from "../language/conversation/challenge-call-gate";
import { useLearnRoutes } from "../learn-context";
import { TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { useChallengeScreen } from "./challenge-context";
import { useIsDuelIntro } from "./challenge-intro";
import { OpensLine } from "./challenge-status-line";

function useStartProblem(): React.ReactNode {
  const t = useExtracted();
  const { start } = useChallengeScreen();

  if (start.problem === "failed") {
    return <ChangeSaveError>{t("That didn't go through. Try again in a moment.")}</ChangeSaveError>;
  }

  if (start.slow) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {t("Still starting. This is taking longer than usual.")}
      </p>
    );
  }

  return null;
}

function StartButton() {
  const t = useExtracted();
  const { challenge, start } = useChallengeScreen();

  return (
    <TaskActions>
      <TaskMainButton busy={start.busy} onClick={() => void start.start()}>
        {challenge.rematch
          ? t("Rematch")
          : t({
              description: "[start-button] Button that starts a learning activity.",
              message: "Start",
            })}
      </TaskMainButton>
    </TaskActions>
  );
}

function ResumeButton() {
  const t = useExtracted();
  const { start } = useChallengeScreen();

  return (
    <TaskActions>
      <TaskMainButton busy={start.busy} onClick={() => void start.start()}>
        {t("Continue")}
      </TaskMainButton>
    </TaskActions>
  );
}

function OpenLink({ children }: { children: React.ReactNode }) {
  const { hrefs } = useChallengeScreen();

  return hrefs.open ? (
    <TaskActions>
      <TaskMainLink href={hrefs.open}>{children}</TaskMainLink>
    </TaskActions>
  ) : null;
}

function PlusRequiredNotice() {
  const { challenge } = useChallengeScreen();
  return challenge.call ? <ChallengeCallGate form="words" /> : null;
}

function useStatusFooter(): { actions: React.ReactNode; line: React.ReactNode } {
  const t = useExtracted();
  const { challenge, start, writing } = useChallengeScreen();
  const isDuel = useIsDuelIntro();
  const { journey } = useLearnRoutes();
  const writingLimit = useLiveLimit(writing?.kind === "refused" ? writing.limit : null);

  if (start.problem === "plusRequired") {
    return { actions: <SubscribeMainAction />, line: <PlusRequiredNotice /> };
  }

  switch (challenge.status) {
    case "ready":
    case "started":
      if (challenge.status === "ready" && writingLimit) {
        return {
          actions: <LimitMainAction limit={writingLimit} />,
          line: <HelpLimitWords limit={writingLimit} />,
        };
      }

      return {
        actions: challenge.status === "ready" ? <StartButton /> : <ResumeButton />,
        line: null,
      };
    case "done":
      return { actions: <OpenLink>{t("See result")}</OpenLink>, line: null };
    case "plusRequired":
      return { actions: <SubscribeMainAction />, line: <PlusRequiredNotice /> };
    case "upcoming":
      return {
        actions: (
          <TaskActions>
            <TaskMainLink href={journey}>{t("See plan")}</TaskMainLink>
          </TaskActions>
        ),
        line: isDuel ? null : <OpensLine />,
      };
    default:
      return challenge.status satisfies never;
  }
}

export function useChallengeFooterNote(): React.ReactNode {
  const { challenge } = useChallengeScreen();
  const startProblem = useStartProblem();
  return challenge.status === "ready" ? startProblem : null;
}

/** A finished challenge with no block to open has nothing to press or say. */
export function useChallengeFooterEmpty(): boolean {
  const { actions, line } = useStatusFooter();
  return !actions && !line;
}

export function ChallengeFooter() {
  const { actions, line } = useStatusFooter();

  return (
    <>
      <StatusRegion>{line}</StatusRegion>
      {actions}
    </>
  );
}
