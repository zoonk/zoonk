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
import { getEarnedBeats } from "../../session/story/story-beats";
import { ExamSpeakingResult } from "../exam-speaking/exam-speaking-result";
import { CallProblem } from "./call-problem";
import { ConversationIntro } from "./conversation-intro";
import { ConversationLive } from "./conversation-live";
import { ConversationResult } from "./conversation-result";
import { getDroppedCall } from "./dropped-call";
import { DroppedCallScreen } from "./dropped-call-screen";
import { holdSavedCall, useSavedCall } from "./saved-call";
import { SpeakingMockResult } from "./speaking-mock-result";
import { type TappedCallAudio } from "./use-call-microphone";
import { type CallRun, useCallRun, useCallRuns } from "./use-call-run";
import { type LiveCallActions } from "./use-live-call";

export type { ConversationConnection } from "./use-call-connection";
export type { TappedCallAudio } from "./use-call-microphone";

type ConversationCompletion =
  | { conversation: CompletedLanguageConversation; status: "completed" }
  | { status: "ended" | "failed" };

export type ConversationActions = LiveCallActions & {
  complete: (
    input: Omit<LanguageConversationCompletionInput, "timeZone">,
  ) => Promise<ConversationCompletion>;
};

export type ConversationHrefs = { exit: string; next: string; nextTask?: (task: string) => string };

type SaveState = "ended" | "failed" | "saving";

const SAVE_FAILED = { status: "failed" } as const;

function LiveCallRun({
  actions,
  callAudio,
  conversation,
  hrefs,
  onRestart,
  onSaved,
  run,
}: {
  actions: ConversationActions;
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  hrefs: ConversationHrefs;
  onRestart: ReturnType<typeof useCallRuns>["onRestart"];
  onSaved: (view: CompletedLanguageConversation) => void;
  run: CallRun;
}) {
  const title = conversation.title;
  const [saving, setSaving] = useState<SaveState | null>(null);
  const { startWith } = run;

  const onEnded = useCallback(
    async (summary: Omit<LanguageConversationCompletionInput, "timeZone"> | null) => {
      setSaving("saving");

      if (!summary) {
        setSaving("failed");
        return;
      }

      const completion = await actions.complete(summary).catch(() => SAVE_FAILED);

      if (completion.status === "completed") {
        onSaved(completion.conversation);
        return;
      }

      setSaving(completion.status);
    },
    [actions, onSaved],
  );

  const { call, end, onRetry, onStart, save } = useCallRun({
    actions,
    callAudio,
    conversation,
    onEnded,
    onRestart,
    run,
  });

  const dropped = getDroppedCall(call);

  if (dropped) {
    return (
      <DroppedCallScreen
        dropped={dropped}
        kind={conversation.planned ? "checkpoint" : conversation.kind}
        limit={call.limit}
        microphoneProblem={call.microphoneProblem}
        name={conversation.character.name}
        onEnd={end}
        onRetry={onRetry}
        onStart={onStart}
        title={title}
      />
    );
  }

  const problem = { exitHref: hrefs.exit, onRetry, title };
  const locked = conversation.locked || call.error === "plusRequired";

  if (locked || (call.phase === "idle" && (startWith === "intro" || call.microphoneProblem))) {
    return (
      <ConversationIntro
        conversation={conversation}
        exitHref={hrefs.exit}
        locked={locked}
        microphoneProblem={call.microphoneProblem}
        onStart={onStart}
      />
    );
  }

  if (saving === "ended") {
    return <CallProblem {...problem} error={saving} limit={null} />;
  }

  const ended = saving || call.phase === "ended";

  if (!ended && call.phase === "failed" && call.error !== "dropped") {
    return <CallProblem {...problem} error={call.error} limit={call.limit} />;
  }

  return (
    <ConversationLive
      call={call}
      conversation={conversation}
      ending={ended ? { onRetry: () => void save(), state: saving ?? "saving" } : null}
      grading={conversation.kind === "speakingMock" || conversation.examTask !== null}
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

  const { onRestart, run } = useCallRuns({ conversation, startWith: callAudio ? "call" : "intro" });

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
        />
      </CelebrationScope>
    );
  }

  return (
    <LiveCallRun
      actions={actions}
      callAudio={run.attempt === 0 ? callAudio : undefined}
      conversation={view}
      hrefs={hrefs}
      key={run.attempt}
      onRestart={onRestart}
      onSaved={onSaved}
      run={run}
    />
  );
}
