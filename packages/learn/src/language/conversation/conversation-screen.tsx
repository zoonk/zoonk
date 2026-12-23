"use client";

import {
  type CompletedLanguageConversation,
  type LanguageConversationCompletionInput,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useCallback, useState } from "react";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { CallProblem } from "../../live-call/call-problem";
import { type CallSummary } from "../../live-call/live-call-so-far";
import { type CallConnectionActions } from "../../live-call/use-call-connection";
import { type TappedCallAudio } from "../../live-call/use-call-microphone";
import { useCallRuns, useLiveCallRun } from "../../live-call/use-live-call-run";
import { getEarnedBeats } from "../../session/story/story-beats";
import { ExamSpeakingResult } from "../exam-speaking/exam-speaking-result";
import { CallLimitScreen } from "./call-limit-screen";
import { ConversationIntro } from "./conversation-intro";
import { ConversationLive } from "./conversation-live";
import { ConversationResult } from "./conversation-result";
import { DroppedConversationScreen } from "./dropped-conversation-screen";
import { holdSavedCall, useSavedCall } from "./saved-call";
import { SpeakingMockResult } from "./speaking-mock-result";
import { useCallGoals } from "./use-call-goals";
import { useTrackCallEnded } from "./use-track-call-ended";

type ConversationCompletion =
  | { conversation: CompletedLanguageConversation; status: "completed" }
  | { status: "ended" | "failed" };

export type ConversationActions = CallConnectionActions & {
  /** Null when the check didn't run. */
  checkObjectives: Parameters<typeof useCallGoals>[0]["checkObjectives"];
  complete: (
    input: Omit<LanguageConversationCompletionInput, "timeZone">,
  ) => Promise<ConversationCompletion>;
};

export type ConversationHrefs = {
  replay?: string;
  history?: string;
  exit: string;
  next: string;
  nextTask?: (task: string) => string;
};

const REFUSED = { status: "failed" } as const;

function LiveConversation({
  actions,
  callAudio,
  conversation,
  goals: { checkExchange, metLabels },
  hrefs,
  onRestart,
  onSaved,
  run: { earlier, startWith },
}: {
  actions: ConversationActions;
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  goals: ReturnType<typeof useCallGoals>;
  hrefs: ConversationHrefs;
  onRestart: ReturnType<typeof useCallRuns>["restart"];
  onSaved: (view: CompletedLanguageConversation) => void;
  run: ReturnType<typeof useCallRuns>["run"];
}) {
  const { examTask, kind, minutes, title } = conversation;
  const onEnded = useTrackCallEnded(kind);

  const save = useCallback(
    async (summary: CallSummary) => {
      const completion = await actions.complete(summary).catch(() => REFUSED);

      if (completion.status !== "completed") {
        return completion.status;
      }

      onSaved(completion.conversation);
      return "saved";
    },
    [actions, onSaved],
  );

  const { call, dropped, end, ending, onIntro, retry, saveRefused, start } = useLiveCallRun({
    actions,
    earlier,
    onRestart,
    save,
    startWith,
    tappedAudio: callAudio,
    task: { checkExchange, minutes, onEnded, timedCues: examTask?.cues },
  });

  if (dropped) {
    return (
      <DroppedConversationScreen
        dropped={dropped}
        kind={conversation.planned ? "checkpoint" : kind}
        limit={call.limit}
        microphoneProblem={call.microphoneProblem}
        name={conversation.character.name}
        onEnd={end}
        onRetry={retry}
        onStart={start}
        title={title}
      />
    );
  }

  const problem = { exitHref: hrefs.exit, onRetry: retry, title };
  const { error } = call;
  const locked = conversation.locked || error === "plusRequired";

  if (locked || onIntro) {
    return (
      <ConversationIntro
        conversation={conversation}
        exitHref={hrefs.exit}
        locked={locked}
        microphoneProblem={call.microphoneProblem}
        onStart={start}
      />
    );
  }

  if (saveRefused) {
    return <CallProblem {...problem} error="ended" />;
  }

  const failure = ending ? null : error;

  if (failure === "limit") {
    return <CallLimitScreen {...problem} limit={call.limit} />;
  }

  if (failure && failure !== "dropped") {
    return <CallProblem {...problem} error={failure} />;
  }

  return (
    <ConversationLive
      call={call}
      conversation={conversation}
      ending={ending}
      grading={kind === "speakingMock" || examTask !== null}
      metLabels={metLabels}
      onEnd={end}
    />
  );
}

export function ConversationScreen({
  actions,
  ask,
  buddy,
  callAudio,
  conversation,
  hrefs,
  openMock,
}: {
  actions: ConversationActions;
  ask: (call: LanguageConversationView) => React.ReactNode;
  buddy?: LearnBuddy | null;
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  hrefs: ConversationHrefs;
  /** A task of a mock still running saves without a result: the mock shows none until it's over. */
  openMock: (mockId: string) => void;
}) {
  const start = useSavedCall(conversation);
  const [view, setView] = useState<CompletedLanguageConversation>(start.view);

  const { restart, run } = useCallRuns(callAudio ? "call" : "intro");
  const { checkObjectives } = actions;
  const goals = useCallGoals({ checkObjectives, conversation });

  const openedWithResult = useFirstValue(Boolean(conversation.result) && !start.held);
  const { result } = view;
  // A locked checkpoint's gate is its only way on.
  const askBuddy = view.locked ? null : ask(view);

  const onSaved = (saved: CompletedLanguageConversation) => {
    if (saved.runningMockId) {
      openMock(saved.runningMockId);
      return;
    }

    holdSavedCall(saved);
    setView(saved);
  };

  const earned = getEarnedBeats({
    ceremony: view.ceremony,
    certificates: view.certificates,
    finishedBlock: view.finishedBlock,
    id: view.id,
    missions: view.missionMoment,
    onboardingMissions: view.onboardingMissions,
    reached: view.reached,
    stageWon: view.stageWon,
  });

  if (result && view.kind === "speakingMock") {
    return (
      <CelebrationScope play={!openedWithResult}>
        <SpeakingMockResult
          ask={askBuddy}
          buddy={buddy}
          conversation={view}
          earned={earned}
          exitHref={hrefs.exit}
          feedback={result.feedback?.kind === "speakingMock" ? result.feedback : null}
          nextHref={hrefs.next}
          replayHref={hrefs.replay}
          historyHref={hrefs.history}
        />
      </CelebrationScope>
    );
  }

  if (result && view.examTask) {
    return (
      <CelebrationScope play={!openedWithResult}>
        <ExamSpeakingResult
          ask={askBuddy}
          buddy={buddy}
          earned={earned}
          examTask={view.examTask}
          exitHref={hrefs.exit}
          feedback={result.feedback?.kind === "examSpeaking" ? result.feedback : null}
          nextHref={hrefs.next}
          nextTaskHref={
            view.examTask.nextTask && hrefs.nextTask ? hrefs.nextTask(view.examTask.nextTask) : null
          }
          replayHref={hrefs.replay}
          historyHref={hrefs.history}
        />
      </CelebrationScope>
    );
  }

  if (result) {
    return (
      <CelebrationScope play={!openedWithResult}>
        <ConversationResult
          ask={askBuddy}
          buddy={buddy}
          conversation={view}
          earned={earned}
          exitHref={hrefs.exit}
          nextHref={hrefs.next}
          result={result}
          replayHref={hrefs.replay}
          historyHref={hrefs.history}
        />
      </CelebrationScope>
    );
  }

  return (
    <LiveConversation
      actions={actions}
      callAudio={run.attempt === 0 ? callAudio : undefined}
      conversation={view}
      goals={goals}
      hrefs={hrefs}
      key={run.attempt}
      onRestart={restart}
      onSaved={onSaved}
      run={run}
    />
  );
}
