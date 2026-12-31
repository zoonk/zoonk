"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { getLineAddress } from "@/lib/practice-call-contract";
import { CALL_MINUTES } from "@zoonk/core/practice/call/call-minutes";
import { type PracticeMood } from "@zoonk/core/practice/practice-person";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { CallIntroFooter } from "@zoonk/learn/live-call/call-intro-footer";
import { CallProblem } from "@zoonk/learn/live-call/call-problem";
import { DroppedCallScreen } from "@zoonk/learn/live-call/dropped-call-screen";
import { type LiveCallError } from "@zoonk/learn/live-call/live-call-lifecycle";
import { type CallSummary } from "@zoonk/learn/live-call/live-call-so-far";
import { type HearLine } from "@zoonk/learn/live-call/use-line-answers";
import { useCallRuns, useLiveCallRun } from "@zoonk/learn/live-call/use-live-call-run";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { connectCall, leaveCall, sendCallLine } from "./call-requests";
import { CallScreen } from "./call-screen";
import { takeMicrophone } from "./held-call";
import { useHint } from "./hint";
import { startChatAction } from "./practice-actions";
import { ON_STAGE, PracticeStage, StageMiddle } from "./practice-stage";
import { trySituationAction } from "./try-actions";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";
import { useWokenLines } from "./use-woken-lines";

const FACE = 168;

type Problem = Exclude<LiveCallError, "dropped" | "limit" | "plusRequired">;

type Props = {
  company: string;
  exitHref: string;
  onSave: (lastSaid: string) => Promise<"failed" | "saved">;
  practice: SeenPractice;
  runId: string;
};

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
        className="bg-background shrink-0"
        onClick={() => chat.run(open)}
        size="lg"
        style={ON_STAGE}
        variant="outline"
      >
        {t({
          description: "A button. Practices a conversation by writing, as in a chat.",
          message: "Write",
        })}
      </Button>
    )
  );
}

function usePracticeTask({
  company,
  onMood,
  runId,
}: {
  company: string;
  onMood: (mood: PracticeMood) => void;
  runId: string;
}) {
  const hearLine: HearLine = useCallback(
    (line) => sendCallLine({ ...line, company, onMood, runId }),
    [company, onMood, runId],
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

/** Their face turns as they speak, never while they only listen: what our rules made of a line comes sooner. */
function useSpokenMood(mood: PracticeMood, isSpeaking: boolean): PracticeMood {
  const [shown, setShown] = useState(mood);

  if (isSpeaking && shown !== mood) {
    setShown(mood);
  }

  return shown;
}

function CallRun({
  company,
  exitHref,
  mood: moodBefore,
  onMood,
  onRestart,
  onSave,
  practice,
  run: { earlier, startWith },
  runId,
  tappedAudio,
}: Props & {
  /** As the call before this one left them. */
  mood: PracticeMood;
  onMood: (mood: PracticeMood) => void;
  onRestart: ReturnType<typeof useCallRuns>["restart"];
  run: ReturnType<typeof useCallRuns>["run"];
  tappedAudio?: NonNullable<ReturnType<typeof takeMicrophone>>;
}) {
  const t = useExtracted();
  const { isHard, offer, person, title } = practice;
  const name = getFirstName(person.name);
  const { ask, forget, hint } = useHint({ company, name, runId });

  // A hint is for the line they were stuck on.
  const onHeard = useCallback(
    (mood: PracticeMood) => {
      forget();
      onMood(mood);
    },
    [forget, onMood],
  );

  const { actions, linesAt, task } = usePracticeTask({ company, onMood: onHeard, runId });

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

  const mood = useSpokenMood(moodBefore, Boolean(call.turn?.characterSpeaking) || ending !== null);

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
      <PracticeStage>
        <TaskFrame
          exitHref={exitHref}
          footer={
            <CallIntroFooter
              callsCharacter
              microphoneProblem={call.microphoneProblem}
              name={name}
              onStart={start}
              secondary={secondary}
              start="idle"
            />
          }
        >
          <StageMiddle className="gap-6">
            <PracticeFace mood={mood} person={person} size={FACE} />
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <p className="text-muted-foreground max-w-md text-pretty">{offer}</p>
          </StageMiddle>
        </TaskFrame>
      </PracticeStage>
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

  return (
    <CallScreen
      call={call}
      ending={ending}
      hint={hint}
      mood={mood}
      onEnd={end}
      onHint={isHard ? undefined : ask}
      person={person}
      saving={t("One moment…")}
    />
  );
}

export function PracticeCall(props: Props) {
  const tappedAudio = useFirstValue(takeMicrophone);
  const { restart, run } = useCallRuns(tappedAudio ? "call" : "intro");
  const [mood, setMood] = useState(props.practice.mood);

  return (
    <CallRun
      {...props}
      key={run.attempt}
      mood={mood}
      onMood={setMood}
      onRestart={restart}
      run={run}
      tappedAudio={tappedAudio ?? undefined}
    />
  );
}
