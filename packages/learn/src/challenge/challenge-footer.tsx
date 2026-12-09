"use client";

import { CalendarClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { HelpLimitWords, LimitMainAction, useLiveLimit } from "../_components/help-limit-notice";
import { ChangeSaveError } from "../_components/save-error";
import { StatusRegion } from "../_components/status-region";
import { GateWords, SubscribeMainAction } from "../_components/subscribe-gate";
import { TaskActions } from "../_components/task-layout";
import { ChallengeCallGate } from "../language/conversation/challenge-call-gate";
import { MockPreparingNote } from "../mock/mock-preparing";
import { TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { useChoiceLine } from "../writing/writing-choice";
import { useChallengeScreen } from "./challenge-context";
import { OpensLine, StatusLine, WaitingLine } from "./challenge-status-line";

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

function KeepStudyingLink() {
  const t = useExtracted();
  const { hrefs } = useChallengeScreen();

  return (
    <TaskActions>
      <TaskMainLink href={hrefs.exit}>{t("Keep studying")}</TaskMainLink>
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
  const t = useExtracted();
  const { challenge } = useChallengeScreen();

  if (challenge.mock) {
    return <GateWords title={t("Mock exams need a subscription")} />;
  }

  if (challenge.call) {
    return <ChallengeCallGate form="words" />;
  }

  return null;
}

function useStatusFooter(): { actions: React.ReactNode; line: React.ReactNode } {
  const t = useExtracted();
  const { challenge, hrefs, start, writing } = useChallengeScreen();
  const writingLimit = useLiveLimit(writing?.kind === "refused" ? writing.limit : null);
  const choiceLine = useChoiceLine();

  if (start.problem === "plusRequired") {
    return { actions: <SubscribeMainAction />, line: <PlusRequiredNotice /> };
  }

  // The mock's written test waits for an exam choice, which Today asks.
  if (typeof start.problem === "object" && start.problem !== null) {
    return {
      actions: (
        <TaskActions>
          <TaskMainLink href={hrefs.exit}>{t("Choose on Today")}</TaskMainLink>
        </TaskActions>
      ),
      line: (
        <StatusLine icon={<CalendarClockIcon className="size-4" />}>
          {choiceLine(start.problem.choiceGroups)}
        </StatusLine>
      ),
    };
  }

  switch (challenge.status) {
    case "ready":
    case "started":
      if (challenge.waitReason) {
        return {
          actions: null,
          line: (
            <StatusLine icon={<CalendarClockIcon className="size-4" />}>
              {t("After the lessons before it")}
            </StatusLine>
          ),
        };
      }

      if (isPreparing({ challenge, start })) {
        return { actions: <KeepStudyingLink />, line: null };
      }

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
    case "tried":
      return { actions: <StartButton />, line: null };
    case "done":
      return { actions: <OpenLink>{t("See result")}</OpenLink>, line: null };
    case "plusRequired":
      return { actions: <SubscribeMainAction />, line: <PlusRequiredNotice /> };
    case "waiting":
      return { actions: null, line: <WaitingLine /> };
    case "queued":
    case "upcoming":
      return { actions: null, line: challenge.mock ? null : <OpensLine /> };
    default:
      return challenge.status satisfies never;
  }
}

type ScreenState = Pick<ReturnType<typeof useChallengeScreen>, "challenge" | "start">;

function isPreparing({ challenge, start }: ScreenState) {
  return (
    start.problem !== "plusRequired" &&
    (challenge.status === "ready" || challenge.status === "started") &&
    !challenge.waitReason &&
    (challenge.access === "preparing" || start.problem === "preparing")
  );
}

function usePreparingNote(): React.ReactNode {
  const t = useExtracted();
  const screen = useChallengeScreen();
  const { mockWriting, start } = screen;

  return isPreparing(screen) ? (
    <MockPreparingNote
      goalId={screen.challenge.goalId}
      surface="scheduledMock"
      title={t("Getting your mock exam ready")}
      wait={{
        read: mockWriting.read,
        written: () => {
          start.clearProblem();
          mockWriting.written();
        },
      }}
    />
  ) : null;
}

export function useChallengeFooterNote(): React.ReactNode {
  const { challenge } = useChallengeScreen();
  const preparing = usePreparingNote();
  const startProblem = useStartProblem();
  const startShows = challenge.status === "ready" && challenge.waitReason === null;
  const start = startShows && !preparing ? startProblem : null;

  return (
    (preparing || start) && (
      <>
        {preparing}
        {start}
      </>
    )
  );
}

/** A mock that can't start yet has nothing to press or say: its page draws the day. */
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
