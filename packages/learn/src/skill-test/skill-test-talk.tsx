"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useEffect, useEffectEvent } from "react";
import { QuestionTitle } from "../_components/question-title";
import { ClockFace } from "../_components/task-clock";
import { useTrackCallEnded } from "../language/conversation/use-track-call-ended";
import { CallIntroFooter } from "../live-call/call-intro-footer";
import { CallOffMessage } from "../live-call/call-off-message";
import { CharacterAvatar } from "../live-call/character-row";
import { type CallSummary } from "../live-call/live-call-so-far";
import { useCallRuns, useLiveCallRun } from "../live-call/use-live-call-run";
import { StoppedActions, toStoppedReason, useStoppedWords } from "./skill-test-call-stopped";
import { SkillTestFrame } from "./skill-test-frame";
import { SkillTestLiveFooter, talkSecondsLeft } from "./skill-test-live-footer";
import { type SkillTestActions, type SkillTestView } from "./skill-test-types";

function TalkBody({
  conversation,
  talking = false,
}: {
  conversation: LanguageConversationView;
  talking?: boolean;
}) {
  const { character, situation } = conversation;

  return (
    <>
      <QuestionTitle>{situation}</QuestionTitle>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-6">
        <span className="[&>span]:size-28 [&>span]:text-4xl">
          <CharacterAvatar name={character.name} talking={talking} />
        </span>
        <span className="text-center text-lg font-semibold tracking-tight">{character.name}</span>
      </div>
    </>
  );
}

function TalkRun({
  actions,
  isSilent,
  onEnded,
  onStopped,
  runs,
  view,
  conversation,
  ...frame
}: {
  actions: SkillTestActions["call"];
  conversation: LanguageConversationView;
  deadline: number | null;
  exitHref: string;
  /** The last call ended with nothing said. */
  isSilent: boolean;
  /** False when no call of theirs ever went live. */
  onEnded: (wasLive: boolean) => void;
  /** The call failed or dropped, which stops the sitting's clock when it was our doing. */
  onStopped: () => void;
  runs: ReturnType<typeof useCallRuns>;
  view: SkillTestView;
}) {
  const save = async (said: CallSummary | null) => {
    onEnded(said !== null);
    return "saved" as const;
  };

  const { call, dropped, end, retry, start } = useLiveCallRun({
    actions,
    earlier: runs.run.earlier,
    onRestart: runs.restart,
    save,
    startWith: runs.run.startWith,
    task: { minutes: conversation.minutes, onEnded: useTrackCallEnded(conversation.kind) },
  });

  const { name } = conversation.character;
  const reason = isSilent ? "silent" : toStoppedReason(call, dropped);
  const words = useStoppedWords({ call, name, reason });
  const isIdle = call.phase === "idle";
  const isStopped = Boolean(dropped) || call.phase === "failed";
  const readStopped = useEffectEvent(onStopped);

  useEffect(() => {
    if (isStopped) {
      readStopped();
    }
  }, [isStopped]);

  if (isStopped) {
    return (
      <SkillTestFrame
        {...frame}
        footer={
          <StoppedActions
            canFinish={dropped !== null}
            onCall={() => (reason === "microphone" ? start(null) : retry())}
            onFinish={() => (dropped ? end() : onEnded(false))}
            reason={reason}
          />
        }
        view={view}
      >
        <CallOffMessage title={words.title}>
          <p className="text-muted-foreground text-base leading-relaxed">{words.text}</p>
        </CallOffMessage>
      </SkillTestFrame>
    );
  }

  if (isIdle) {
    return (
      <SkillTestFrame
        {...frame}
        footer={
          <CallIntroFooter
            callsCharacter
            canType={false}
            microphoneProblem={call.microphoneProblem}
            name={name}
            onStart={start}
            start="idle"
          />
        }
        footerNote={
          isSilent && (
            <p className="text-destructive-text" role="alert">{`${words.title}. ${words.text}`}</p>
          )
        }
        view={view}
      >
        <TalkBody conversation={conversation} />
      </SkillTestFrame>
    );
  }

  const isGreeted = Boolean(call.turn?.greeted);

  return (
    <SkillTestFrame
      {...frame}
      clock={isGreeted && <ClockFace ms={talkSecondsLeft(call, conversation) * MS_PER_SECOND} />}
      exitHref={null}
      footer={<SkillTestLiveFooter call={call} conversation={conversation} onEnd={end} />}
      view={view}
    >
      <TalkBody conversation={conversation} talking={Boolean(call.turn?.characterSpeaking)} />
    </SkillTestFrame>
  );
}

/**
 * The talk: who's calling and what about, then the call alone, with no transcript, no phrases and
 * nothing to type in. It's heard out once it started, even past the sitting's own time.
 */
export function SkillTestTalkScreen({
  actions,
  conversation,
  onStart,
  ...run
}: Omit<React.ComponentProps<typeof TalkRun>, "actions" | "runs"> & {
  actions: SkillTestActions["call"];
  /** The time running out no longer ends anything. */
  onStart: () => void;
}) {
  const runs = useCallRuns("intro");

  const callActions = {
    ...actions,
    connect: () => {
      onStart();
      return actions.connect();
    },
  };

  return (
    <TalkRun
      {...run}
      actions={callActions}
      conversation={conversation}
      key={runs.run.attempt}
      runs={runs}
    />
  );
}
