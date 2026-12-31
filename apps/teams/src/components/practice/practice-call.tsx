"use client";

import { getLineAddress } from "@/lib/practice-call-contract";
import { CALL_MINUTES } from "@zoonk/core/practice/call/call-minutes";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { useTaskAsideShown } from "@zoonk/learn/_components/task-header";
import { CallIntroFooter } from "@zoonk/learn/live-call/call-intro-footer";
import { CallProblem } from "@zoonk/learn/live-call/call-problem";
import { DroppedCallScreen } from "@zoonk/learn/live-call/dropped-call-screen";
import { type LiveCallError } from "@zoonk/learn/live-call/live-call-lifecycle";
import { LiveCallScreen } from "@zoonk/learn/live-call/live-call-screen";
import { type CallSummary } from "@zoonk/learn/live-call/live-call-so-far";
import { type HearLine } from "@zoonk/learn/live-call/use-line-answers";
import { useCallRuns, useLiveCallRun } from "@zoonk/learn/live-call/use-live-call-run";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getFirstName } from "@zoonk/utils/first-name";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { CallGoals, CallGoalsCount, CallGoalsRow } from "./call-goals";
import { connectCall, leaveCall, sendCallLine } from "./call-requests";
import { useChatHint } from "./chat-hint";
import { takeMicrophone } from "./held-call";
import { startChatAction } from "./practice-actions";
import { OtherPerson, QuietLine } from "./practice-parts";
import { trySituationAction } from "./try-actions";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";
import { useWokenLines } from "./use-woken-lines";

type Problem = Exclude<LiveCallError, "dropped" | "limit" | "plusRequired">;

type Props = {
  company: string;
  exitHref: string;
  onSave: (lastSaid: string) => Promise<"failed" | "saved">;
  practice: SeenPractice;
  runId: string;
};

function toSentenceStart(text: string, language: string): string {
  const [first = "", ...rest] = text;
  return `${first.toLocaleUpperCase(language)}${rest.join("")}`;
}

/** Nobody's plan has a say in a practice, so its call never stops for one. */
function toProblem(error: LiveCallError | null): Problem | null {
  if (error === "dropped") {
    return null;
  }

  return error === "limit" || error === "plusRequired" ? "ended" : error;
}

function ByChat({ company, practice }: Pick<Props, "company" | "practice">) {
  const t = useExtracted();
  const chat = usePracticeAction();
  const { isHard, situationId, tryOf, workId } = practice;

  const open = async (): Promise<PracticeAnswer> => {
    if (situationId) {
      return startChatAction({ company, isHard, situationId, workId });
    }

    const tried = tryOf
      ? await trySituationAction({ channel: "chat", company, isHard, situationId: tryOf })
      : null;

    return tried?.status === "ready" ? tried.data : { isFailed: true };
  };

  return (
    (situationId || tryOf) && (
      <Button
        busy={chat.isBusy}
        className="shrink-0"
        onClick={() => chat.run(open)}
        size="lg"
        variant="outline"
      >
        {t("By chat")}
      </Button>
    )
  );
}

function usePracticeTask({
  company,
  onGoals,
  runId,
}: {
  company: string;
  onGoals: (goalsDone: boolean[]) => void;
  runId: string;
}) {
  const hearLine: HearLine = useCallback(
    (line) => sendCallLine({ ...line, company, onGoals, runId }),
    [company, onGoals, runId],
  );

  const [linesAt, setLinesAt] = useState<string | null>(null);

  const actions = useMemo(
    () => ({
      connect: async () => {
        const connected = await connectCall({ company, runId });

        if (connected.status === "ready") {
          const { connectionId } = connected.setup;
          setLinesAt(getLineAddress({ company, connectionId, runId }));
        }

        return connected;
      },
      end: (connectionId: string) => leaveCall({ company, connectionId, runId }),
    }),
    [company, runId],
  );

  return { actions, linesAt, task: { hearLine, hiding: "drops", minutes: CALL_MINUTES } as const };
}

function CallRun({
  company,
  exitHref,
  goalsDone,
  onGoals,
  onRestart,
  onSave,
  practice,
  run: { earlier, startWith },
  runId,
  tappedAudio,
}: Props & {
  goalsDone: boolean[];
  onGoals: (goalsDone: boolean[]) => void;
  onRestart: ReturnType<typeof useCallRuns>["restart"];
  run: ReturnType<typeof useCallRuns>["run"];
  tappedAudio?: NonNullable<ReturnType<typeof takeMicrophone>>;
}) {
  const t = useExtracted();
  const isAsideShown = useTaskAsideShown();
  const { goals, isHard, language, offer, person, story, title } = practice;
  const name = getFirstName(person.name);
  const { ask, forget, hint } = useChatHint({ company, name, runId });

  // A hint is for the line they were stuck on.
  const onHeard = useCallback(
    (done: boolean[]) => {
      forget();
      onGoals(done);
    },
    [forget, onGoals],
  );

  const { actions, linesAt, task } = usePracticeTask({ company, onGoals: onHeard, runId });

  const save = useCallback(
    async (summary: CallSummary | null) => {
      if (!summary) {
        return "failed";
      }

      const last = summary.turns.at(-1);
      return onSave(last?.speaker === "character" ? last.text : "");
    },
    [onSave],
  );

  const { call, dropped, end, ending, onIntro, retry, saveRefused, start } = useLiveCallRun({
    actions,
    earlier,
    onRestart,
    save,
    startWith,
    tappedAudio,
    task,
  });

  useWokenLines({ address: linesAt, phase: call.phase });

  const secondary = <ByChat company={company} practice={practice} />;

  if (dropped) {
    return (
      <DroppedCallScreen
        dropped={dropped}
        microphoneProblem={call.microphoneProblem}
        name={name}
        onEnd={end}
        onRetry={retry}
        onStart={start}
        refusal={null}
        title={title}
      />
    );
  }

  if (onIntro) {
    return (
      <TaskFrame
        exitHref={exitHref}
        footer={
          <CallIntroFooter
            callsCharacter={false}
            microphoneProblem={call.microphoneProblem}
            name={name}
            onStart={start}
            secondary={secondary}
            start="idle"
          />
        }
        headerTitle={title}
      >
        <h1 className="text-title text-balance">{title}</h1>
        <OtherPerson name={person.name} relation={person.relation} />
        <p className="text-reading leading-relaxed">
          {story} {offer}
        </p>
        <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
          {t("Only you hear this. {name} is an AI.", { name })}
        </QuietLine>
      </TaskFrame>
    );
  }

  const problem = saveRefused ? "ended" : toProblem(ending ? null : call.error);

  if (problem) {
    return (
      <CallProblem
        error={problem}
        exitHref={exitHref}
        onRetry={retry}
        secondary={secondary}
        title={title}
      />
    );
  }

  const shown = isHard ? null : { done: goalsDone, goals };

  return (
    <LiveCallScreen
      above={shown && !isAsideShown && <CallGoalsRow {...shown} />}
      aside={
        shown
          ? {
              children: <CallGoals {...shown} />,
              label: t("Call goals"),
              meta: <CallGoalsCount {...shown} />,
              title: t("Call goals"),
            }
          : undefined
      }
      call={call}
      character={{ detail: toSentenceStart(person.relation, language), name }}
      ending={ending}
      language={language}
      onEnd={end}
      onHelp={isHard ? undefined : ask}
      saving={t("One moment…")}
      timedMinutes={CALL_MINUTES}
      tip={hint}
      title={title}
    />
  );
}

export function PracticeCall(props: Props) {
  const tappedAudio = useFirstValue(takeMicrophone);
  const { restart, run } = useCallRuns(tappedAudio ? "call" : "intro");
  const [goalsDone, setGoalsDone] = useState<boolean[]>([]);

  return (
    <CallRun
      {...props}
      goalsDone={goalsDone}
      key={run.attempt}
      onGoals={setGoalsDone}
      onRestart={restart}
      run={run}
      tappedAudio={tappedAudio ?? undefined}
    />
  );
}
