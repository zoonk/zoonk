"use client";

import { useExtracted } from "next-intl";
import { createContext, use } from "react";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { OpeningWaitLine } from "../_components/opening-wait-line";
import { ChangeSaveError } from "../_components/save-error";
import { PageHasMainAction } from "../_components/suggestion";
import { usePendingSender } from "../_utils/use-pending-sender";
import { useSlowWait } from "../_utils/use-slow-wait";
import { type WaitState } from "../_utils/wait-state";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";
import { useLearnRoutes } from "../learn-context";
import { useMoreMapsLabel } from "../session/extra-time-button";
import { useSessionAction } from "../session/use-session-action";
import { useGoalSwitchPending } from "../shell/goal-switcher";
import { TodayBar } from "./today-bar";
import { useTodayScreen } from "./today-context";
import { TodayExamOver } from "./today-exam-over";
import { NEXT_TITLE_ID } from "./today-ids";
import { useContinueSession } from "./use-continue-session";
import {
  useDayState,
  useHasNextBlock,
  useSessionState,
  useTodayPastDate,
  useUpNextLessons,
} from "./use-today-copy";

type SessionAction = ReturnType<typeof useSessionAction> & { wait: WaitState };

/** The up-next list's first row sends it too; only the control that sent it spins. */
type KeepLearningAction = SessionAction & { openFromRow: () => void; rowSent: boolean };

type TodayContinue = ReturnType<typeof useContinueSession> & {
  keep: KeepLearningAction;
  wait: WaitState;
};

const TodayContinueContext = createContext<TodayContinue | null>(null);

/**
 * One action for the button, Enter and the status line, and one for "Keep learning" and the up-next
 * list's first row, so a tap on either is one request.
 */
export function TodayContinueProvider({ children }: { children: React.ReactNode }) {
  const { actions } = useTodayScreen();
  const kind = useTodayActionKind();
  const session = useContinueSession({ enterKey: kind === "continue" });
  const wait = useSlowWait(session.isPending);

  const keep = useSessionAction({
    action: actions.addExtraTime,
    enterKey: kind === "keepLearning",
  });

  const keepWait = useSlowWait(keep.isPending);
  const [keepSender, setKeepSender] = usePendingSender<"row">(keep.isPending);

  const openFromRow = () => {
    setKeepSender("row");
    keep.run();
  };

  const keepAction = { ...keep, openFromRow, rowSent: keepSender === "row", wait: keepWait };

  return (
    <TodayContinueContext value={{ ...session, keep: keepAction, wait }}>
      <PageHasMainAction value={kind !== null}>{children}</PageHasMainAction>
    </TodayContinueContext>
  );
}

function useTodayContinue(): TodayContinue {
  const value = use(TodayContinueContext);

  if (!value) {
    throw new Error("Today's action must be used within TodayContinueProvider");
  }

  return value;
}

export function useKeepLearning(): KeepLearningAction {
  return useTodayContinue().keep;
}

function useTodayContinueSpeaking(): boolean {
  const { failed, wait } = useTodayContinue();
  return failed || wait !== "none";
}

function TodayContinueStatus() {
  const t = useExtracted();
  const { failed, wait } = useTodayContinue();

  return (
    <>
      <OpeningWaitLine wait={wait} />

      {failed && (
        <span className="text-destructive-text" role="alert">
          {t("We couldn't open the next step. Try again.")}
        </span>
      )}
    </>
  );
}

function useContinueLabel(): string {
  const t = useExtracted();
  const { started } = useSessionState();
  const { today } = useTodayScreen();
  const unitCallName = useUnitCallName();
  const { blocks, nextPosition } = today.session;
  const call = blocks.find((block) => block.position === nextPosition)?.checkpoint?.unitCall;

  if (call?.characterName) {
    return unitCallName(call).title;
  }

  return started
    ? t("Continue")
    : t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      });
}

function ContinueLink({ href }: { href: string }) {
  const label = useContinueLabel();
  const switching = useGoalSwitchPending();

  return (
    <TodayBar>
      <EnterLink
        aria-describedby={NEXT_TITLE_ID}
        enabled={!switching}
        href={href}
        lessonWritten={href.startsWith("/learn/")}
      >
        {label}
      </EnterLink>
    </TodayBar>
  );
}

function ContinueButton() {
  const { actions } = useTodayScreen();
  const label = useContinueLabel();
  const { isPending, run } = useTodayContinue();
  const speaking = useTodayContinueSpeaking();

  if (actions.continueHref) {
    return <ContinueLink href={actions.continueHref} />;
  }

  return (
    <TodayBar note={speaking && <TodayContinueStatus />}>
      <EnterButton aria-describedby={NEXT_TITLE_ID} busy={isPending} enter="host" onClick={run}>
        {label}
      </EnterButton>
    </TodayBar>
  );
}

function SummaryLink() {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const switching = useGoalSwitchPending();

  return (
    <TodayBar>
      <EnterLink enabled={!switching} href={actions.summaryHref}>
        {t("See summary")}
      </EnterLink>
    </TodayBar>
  );
}

function SaveAction({
  action,
  children,
}: {
  action: () => Promise<boolean>;
  children: React.ReactNode;
}) {
  const { failed, isPending, run } = useSessionAction({ action });

  return (
    <TodayBar note={failed && <ChangeSaveError />}>
      <EnterButton busy={isPending} onClick={run}>
        {children}
      </EnterButton>
    </TodayBar>
  );
}

function PracticeTime() {
  const t = useExtracted();
  const moreMapsLabel = useMoreMapsLabel();
  const { actions, today } = useTodayScreen();
  const { extraTime } = today.session;

  if (!extraTime.available) {
    return null;
  }

  return (
    <SaveAction action={actions.addExtraTime}>
      {extraTime.maps
        ? moreMapsLabel(extraTime.maps)
        : t("Practice {minutes} min", { minutes: String(extraTime.minutes) })}
    </SaveAction>
  );
}

function PrepareLessons() {
  const t = useExtracted();
  const { actions } = useTodayScreen();

  return (
    <SaveAction action={actions.prepareLessons}>
      {t({
        description: "Button that asks for today's lessons to be made ready.",
        message: "Get lessons",
      })}
    </SaveAction>
  );
}

function KeepLearning() {
  const t = useExtracted();
  const { failed, isPending, rowSent, run, wait } = useKeepLearning();
  const speaking = failed || wait !== "none";

  return (
    <TodayBar
      note={
        speaking && (
          <>
            <OpeningWaitLine wait={wait} />

            {failed && (
              <span className="text-destructive-text" role="alert">
                {t("We couldn't open your next lessons. Try again.")}
              </span>
            )}
          </>
        )
      }
    >
      <EnterButton busy={isPending && !rowSent} disabled={rowSent} enter="host" onClick={run}>
        {t("Keep learning")}
      </EnterButton>
    </TodayBar>
  );
}

function SeePlanLink() {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const switching = useGoalSwitchPending();

  return (
    <TodayBar>
      <EnterLink enabled={!switching} href={routes.journey}>
        {t("See plan")}
      </EnterLink>
    </TodayBar>
  );
}

const TODAY_ACTIONS = {
  continue: <ContinueButton />,
  examOver: <TodayExamOver />,
  keepLearning: <KeepLearning />,
  practice: <PracticeTime />,
  prepare: <PrepareLessons />,
  seePlan: <SeePlanLink />,
  summary: <SummaryLink />,
} as const;

function useTodayActionKind(): keyof typeof TODAY_ACTIONS | null {
  const { today } = useTodayScreen();
  const state = useDayState();
  const pastDate = useTodayPastDate();
  const hasNext = useHasNextBlock();
  const keepLearning = useUpNextLessons().length > 0;

  if (pastDate) {
    return today.goal.kind === "exam" ? "examOver" : "seePlan";
  }

  if (keepLearning && !hasNext) {
    return "keepLearning";
  }

  // A started day asks from its list's row for the lessons to come.
  if (state === "prepare") {
    return today.session.blocks.length === 0 ? "prepare" : null;
  }

  // A done day keeps its "done" while an extra is next, and Continue plays it.
  if (hasNext) {
    return "continue";
  }

  if (state === "done") {
    return "summary";
  }

  // With nothing new on the list, practice is the day's one action; once the day is done it is
  // only an extra, so it stays in the page.
  if (state === "ahead" || state === "rest") {
    return "practice";
  }

  return null;
}

/** Pinned at the page's bottom on a phone and a computer (rule 4); a day with nothing to start has none. */
export function TodayAction() {
  const kind = useTodayActionKind();
  return kind ? TODAY_ACTIONS[kind] : null;
}
