"use client";

import {
  type CompletedLanguageConversation,
  type LanguageConversationCompletionInput,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useCallback, useEffect, useRef, useState } from "react";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { getEarnedBeats } from "../../session/story/story-beats";
import { ExamSpeakingResult } from "../exam-speaking/exam-speaking-result";
import { CallProblem } from "./call-problem";
import { ConversationIntro } from "./conversation-intro";
import { useConversationTitle } from "./conversation-labels";
import { ConversationLive } from "./conversation-live";
import { ConversationResult } from "./conversation-result";
import { getDroppedCall } from "./dropped-call";
import { DroppedCallScreen } from "./dropped-call-screen";
import { type CallSoFar, newCallSoFar } from "./live-call-so-far";
import { SpeakingMockResult } from "./speaking-mock-result";
import { type CallAudio, type TappedCallAudio } from "./use-call-microphone";
import { type CallStartOutcome } from "./use-call-start";
import { type LiveCallActions, useLiveCall } from "./use-live-call";

export type { ConversationConnection } from "./use-call-connection";
export type { TappedCallAudio } from "./use-call-microphone";

type ConversationCompletion =
  | { conversation: CompletedLanguageConversation; status: "completed" }
  | { status: "ended" | "failed" | "takenOver" };

export type ConversationActions = LiveCallActions & {
  complete: (
    input: Omit<LanguageConversationCompletionInput, "timeZone">,
  ) => Promise<ConversationCompletion>;
  startAgain?: () => Promise<CallStartOutcome>;
};

export type ConversationHrefs = { exit: string; next: string; nextTask?: (task: string) => string };

type RunStart = "call" | "intro" | "takeover";

type SaveState = "closing" | "ended" | "failed" | "saving" | "takenOver";

const SAVE_FAILED = { status: "failed" } as const;

function LiveCallRun({
  actions,
  callAudio,
  conversation,
  earlier,
  hrefs,
  onRestart,
  onSaved,
  startWith,
}: {
  actions: ConversationActions;
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  earlier: CallSoFar;
  hrefs: ConversationHrefs;
  onRestart: (run: { earlier: CallSoFar; startWith: RunStart }) => void;
  onSaved: (view: CompletedLanguageConversation) => void;
  startWith: RunStart;
}) {
  const title = useConversationTitle(conversation);
  const call = useLiveCall({ actions, conversation, earlier, tappedAudio: callAudio });
  const [saving, setSaving] = useState<SaveState | null>(null);
  const { finish, start } = call;

  // A dropped call's reconnect may still be reserving: the next run must name its connection. Only
  // the latest restart goes ahead, and none once the call was ended or the screen left.
  const restarts = useRef(0);

  const restart = (next: RunStart) => {
    restarts.current += 1;
    const mine = restarts.current;
    const settled = call.continuing ? call.settle() : Promise.resolve();

    void settled.then(() => {
      if (restarts.current === mine) {
        onRestart({ earlier: call.getCallSoFar(), startWith: next });
      }
    });
  };

  const hangUp = () => {
    restarts.current += 1;
    call.hangUp();
  };

  useEffect(
    () => () => {
      restarts.current += 1;
    },
    [],
  );

  const save = useCallback(async () => {
    setSaving("saving");
    const summary = await finish();

    // Nothing is saved, reviewed or rewarded until the server confirmed the call closed.
    if (!summary) {
      setSaving("closing");
      return;
    }

    const completion = await actions.complete(summary).catch(() => SAVE_FAILED);

    if (completion.status === "completed") {
      onSaved(completion.conversation);
      return;
    }

    setSaving(completion.status);
  }, [actions, finish, onSaved]);

  const saved = useRef(false);

  useEffect(() => {
    if (call.phase === "ended" && !saved.current) {
      saved.current = true;
      void save();
    }
  }, [call.phase, save]);

  // The start waits a microtask the cleanup cancels, so Strict Mode's replayed effect starts the
  // call only once.
  const autoStarted = useRef(false);

  useEffect(() => {
    if (startWith === "intro" || autoStarted.current) {
      return;
    }

    const replaced = new AbortController();

    queueMicrotask(() => {
      if (replaced.signal.aborted || autoStarted.current) {
        return;
      }

      autoStarted.current = true;
      void start({ takeover: startWith === "takeover" });
    });

    return () => replaced.abort();
  }, [start, startWith]);

  // A reconnect's End ends the call, on what was said; a first call's goes back to its start.
  const end =
    call.phase === "connecting"
      ? () => {
          if (call.continuing) {
            call.cancelStart();
            hangUp();
            return;
          }

          call.cancel();
          restart("intro");
        }
      : hangUp;

  const onStart = (audio: CallAudio | null) =>
    void start({ audio, takeover: startWith === "takeover" });

  const onRetry = () => restart("call");
  const onTakeover = () => restart("takeover");

  const dropped = getDroppedCall(call);

  if (dropped) {
    return (
      <DroppedCallScreen
        dropped={dropped}
        limit={call.limit}
        microphoneProblem={call.microphoneProblem}
        name={conversation.character.name}
        onEnd={hangUp}
        onRetry={onRetry}
        onStart={onStart}
        onTakeover={onTakeover}
        title={title}
      />
    );
  }

  const problem = { exitHref: hrefs.exit, onRetry, onTakeover, title };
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

  if (saving === "ended" || saving === "takenOver") {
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
  // A call opened after it ended told its story then, so it shows its result alone.
  const [view, setView] = useState<CompletedLanguageConversation>({
    ...conversation,
    ceremony: null,
    certificates: [],
    missionMoment: null,
    reached: NOTHING_REACHED,
  });

  const [run, setRun] = useState<{ attempt: number; earlier: CallSoFar; startWith: RunStart }>(
    () => ({
      attempt: 0,
      earlier: newCallSoFar(conversation),
      startWith: callAudio ? "call" : "intro",
    }),
  );

  const openedWithResult = useFirstValue(Boolean(conversation.result));
  const { result } = view;
  // A locked checkpoint's gate is its only way on.
  const askBuddy = view.locked ? null : ask(view);

  const onSaved = (saved: CompletedLanguageConversation) => {
    if (saved.runningMockId) {
      openMock(saved.runningMockId);
      return;
    }

    setView(saved);
  };

  const earned = getEarnedBeats({
    ceremony: view.ceremony,
    certificates: view.certificates,
    id: view.id,
    missions: view.missionMoment,
    reached: view.reached,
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
          onTryAgain={actions.startAgain ?? null}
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
          conversation={view}
          earned={earned}
          examTask={view.examTask}
          exitHref={hrefs.exit}
          feedback={result.feedback?.kind === "examSpeaking" ? result.feedback : null}
          nextHref={hrefs.next}
          nextTaskHref={
            view.examTask.nextTask && hrefs.nextTask ? hrefs.nextTask(view.examTask.nextTask) : null
          }
          onTryAgain={actions.startAgain ?? null}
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
      callAudio={callAudio}
      conversation={view}
      earlier={run.earlier}
      hrefs={hrefs}
      key={run.attempt}
      onRestart={(next) => setRun((current) => ({ ...next, attempt: current.attempt + 1 }))}
      onSaved={onSaved}
      startWith={run.startWith}
    />
  );
}
