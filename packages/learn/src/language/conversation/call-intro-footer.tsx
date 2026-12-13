"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { Button } from "@zoonk/ui/components/button";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { type MicrophoneProblem } from "@zoonk/ui/hooks/use-voice-recorder";
import { HELD_ASK_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { useExtracted } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StatusRegion } from "../../_components/status-region";
import { SubscribeMainAction } from "../../_components/subscribe-gate";
import { TaskActions } from "../../_components/task-layout";
import { TaskMainButton } from "../../shell/task-frame";
import { ChallengeCallGate } from "./challenge-call-gate";
import { CallReason, SoundNote } from "./conversation-parts";
import { loadLiveCallSession } from "./load-live-call-session";
import { type CallAudio, openCallAudio, openTypedCallAudio } from "./use-call-microphone";

export type CallIntroFooterState = "failed" | "idle" | "plusRequired" | "starting";

/** Long enough for a microphone already allowed to answer without a prompt. */
const PROMPT_SHOWN_MS = 300;

/** An examiner isn't someone the learner calls, so exams keep "Start call". */
function callsCharacter(conversation: Pick<LanguageConversationIntro, "examTask" | "kind">) {
  return !conversation.examTask && conversation.kind !== "speakingMock";
}

function preloadLiveCall() {
  void loadLiveCallSession();
}

/**
 * The tap asks for the microphone before anything is reserved: Safari on iOS asks only during a
 * tap, and a call the learner can't speak in shouldn't start on its own.
 */
function useMicrophoneAsk({
  onAudio,
  problem,
}: {
  onAudio: (audio: CallAudio) => void;
  problem: MicrophoneProblem | null;
}) {
  const [ask, setAsk] = useState<"asking" | "idle" | MicrophoneProblem>(problem ?? "idle");
  const attempt = useRef(0);
  const prompting = useTakingLong({ active: ask === "asking", afterMs: PROMPT_SHOWN_MS });

  // Activity runs this when the screen hides too: a prompt answered meanwhile starts nothing.
  useEffect(
    () => () => {
      attempt.current += 1;
      setAsk("idle");
    },
    [],
  );

  const call = async () => {
    const mine = attempt.current + 1;
    attempt.current = mine;
    setAsk("asking");
    const audio = await openCallAudio();
    const current = mine === attempt.current;

    if (typeof audio === "string") {
      if (current) {
        setAsk(audio);
      }

      return;
    }

    if (!current) {
      audio.stop();
      return;
    }

    setAsk("idle");
    onAudio(audio);
  };

  const typeInstead = () => {
    attempt.current += 1;
    setAsk("idle");
    onAudio(openTypedCallAudio());
  };

  return {
    asking: ask === "asking",
    call: () => void call(),
    problem: ask === "asking" || ask === "idle" ? null : ask,
    prompting,
    typeInstead,
  };
}

/**
 * Its status region is mounted from the start, so a line that replaces a refused Start is read out.
 */
export function useCallIntroFooter({
  conversation,
  microphoneProblem = null,
  onStart,
  start,
}: {
  conversation: Pick<LanguageConversationIntro, "character" | "examTask" | "kind">;
  microphoneProblem?: MicrophoneProblem | null;
  onStart: (audio: CallAudio) => void;
  start: CallIntroFooterState;
}) {
  const t = useExtracted();
  const microphone = useMicrophoneAsk({ onAudio: onStart, problem: microphoneProblem });
  const { name } = conversation.character;
  const status = useRef<HTMLDivElement>(null);

  // Focus the refusal before TaskFrame moves focus from the removed button to the bar.
  useLayoutEffect(() => {
    if (microphone.problem && document.activeElement === document.body) {
      status.current?.focus();
    }
  }, [microphone.problem]);

  const locked = start === "plusRequired";

  const note = (
    <>
      <StatusRegion>{locked && <ChallengeCallGate form="words" />}</StatusRegion>
      {!locked && !microphone.problem && <SoundNote />}
    </>
  );

  const footer = locked ? (
    <SubscribeMainAction />
  ) : (
    <>
      <StatusRegion className="outline-none" ref={status} tabIndex={-1}>
        {microphone.problem && <MicrophoneOff name={name} problem={microphone.problem} />}

        {microphone.prompting && (
          <p className="text-muted-foreground text-sm">
            {t("Allow the microphone to talk with {name}.", { name })}
          </p>
        )}
      </StatusRegion>

      {microphone.problem ? (
        <TaskActions>
          <Button
            className="shrink-0"
            {...{ [HELD_ASK_ATTRIBUTE]: "microphone" }}
            onClick={microphone.call}
            size="lg"
            type="button"
            variant="outline"
          >
            {t("Try again")}
          </Button>
          <TaskMainButton onClick={microphone.typeInstead}>{t("Type instead")}</TaskMainButton>
        </TaskActions>
      ) : (
        <CallIntroActions
          callsCharacter={callsCharacter(conversation)}
          name={name}
          onStart={microphone.call}
          start={microphone.asking ? "starting" : start}
        />
      )}
    </>
  );

  return { footer, note };
}

/** What stopped the microphone and what to do, for a call's footer or a dropped call's screen. */
export function useMicrophoneOffWords({
  name,
  problem,
}: {
  name: string;
  problem: MicrophoneProblem;
}): { text: string; title: string } {
  const t = useExtracted();

  return problem === "unavailable"
    ? {
        text: t(
          "Check that a microphone is connected and no other app is using it, or do this call by typing.",
        ),
        title: t("We can't use your microphone"),
      }
    : {
        text: t(
          "Allow the microphone for Zoonk in your browser settings to talk with {name}, or do this call by typing.",
          { name },
        ),
        title: t("Your microphone is off"),
      };
}

function MicrophoneOff({ name, problem }: { name: string; problem: MicrophoneProblem }) {
  const words = useMicrophoneOffWords({ name, problem });

  return (
    <CallReason className="pb-1" title={words.title}>
      <p className="text-muted-foreground text-sm">{words.text}</p>
    </CallReason>
  );
}

function CallIntroActions({
  callsCharacter: isCall,
  name,
  onStart,
  start,
}: {
  callsCharacter: boolean;
  name: string;
  onStart: () => void;
  start: CallIntroFooterState;
}) {
  const t = useExtracted();

  const starting = start === "starting";

  return (
    <>
      {start === "failed" && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("The call didn't start. Try again in a moment.")}
        </p>
      )}

      <TaskActions
        onFocus={preloadLiveCall}
        onPointerDown={preloadLiveCall}
        onPointerEnter={preloadLiveCall}
      >
        <TaskMainButton asks="microphone" busy={starting} onClick={onStart}>
          {isCall ? t("Call {name}", { name }) : t("Start call")}
        </TaskMainButton>
      </TaskActions>
    </>
  );
}
