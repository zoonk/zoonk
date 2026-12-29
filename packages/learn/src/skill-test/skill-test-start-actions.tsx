"use client";

import { useExtracted } from "next-intl";
import { useGateTitle } from "../_components/gate-title";
import {
  type CallLimit,
  type HelpLimit,
  HelpLimitWords,
  useCallLimitLine,
  useLiveLimit,
} from "../_components/help-limit-notice";
import { ChangeSaveError } from "../_components/save-error";
import { StatusRegion } from "../_components/status-region";
import { GateWords, SubscribeMainAction } from "../_components/subscribe-gate";
import { TaskActions } from "../_components/task-layout";
import { MicrophoneOff, useMicrophoneAsk } from "../language/conversation/call-intro-footer";
import { useCallLimitTitle } from "../language/conversation/call-limit-message";
import { useRefusalCopy } from "../language/conversation/call-refusal-copy";
import { TaskMainButton } from "../shell/task-frame";

/** Why pressing Start didn't open the test. */
export type SkillTestRefusal =
  | { limit: HelpLimit; status: "limit" }
  | { limit: CallLimit; status: "callLimit" }
  | { status: "failed" | "paused" | "plusRequired" };

function CallLimitGate({ limit }: { limit: CallLimit }) {
  const title = useCallLimitTitle(limit);
  return <GateWords title={title} {...useCallLimitLine(limit)} />;
}

function Refusal({ refusal }: { refusal: SkillTestRefusal }) {
  const copy = useRefusalCopy();
  const gateTitle = useGateTitle();
  const t = useExtracted();

  switch (refusal.status) {
    case "limit":
      return <HelpLimitWords limit={refusal.limit} />;
    case "callLimit":
      return <CallLimitGate limit={refusal.limit} />;
    case "paused":
      return <GateWords line={copy.callsPaused.text} title={copy.callsPaused.title} />;
    case "plusRequired":
      return <GateWords title={gateTitle(t("This test needs a subscription"))} />;
    case "failed":
      return (
        <ChangeSaveError>{t("That didn’t go through. Try again in a moment.")}</ChangeSaveError>
      );
    default:
      return refusal satisfies never;
  }
}

function PressActions({
  busy,
  isAgain,
  isWriting,
  needsMicrophone,
  onPress,
}: {
  busy: boolean;
  isAgain: boolean;
  isWriting: boolean;
  needsMicrophone: boolean;
  onPress: () => void;
}) {
  const t = useExtracted();

  const start = t({
    description: "[start-button] Button that starts a learning activity.",
    message: "Start",
  });

  return (
    <TaskActions>
      <TaskMainButton
        asks={needsMicrophone ? "microphone" : undefined}
        busy={busy}
        disabled={isWriting}
        onClick={onPress}
      >
        {isAgain ? t("Try again") : start}
      </TaskMainButton>
    </TaskActions>
  );
}

/** A language's test ends with a call, so its Start checks the microphone first. */
function CheckedStart({
  children,
  onStart,
  ...press
}: Omit<React.ComponentProps<typeof PressActions>, "needsMicrophone" | "onPress"> & {
  children: React.ReactNode;
  onStart: () => void;
}) {
  const t = useExtracted();

  const microphone = useMicrophoneAsk({
    onAudio: (audio) => {
      audio.stop();
      onStart();
    },
    problem: null,
  });

  return (
    <>
      <StatusRegion>
        {microphone.problem ? (
          <MicrophoneOff canType={false} name={null} problem={microphone.problem} />
        ) : (
          children
        )}
        {microphone.prompting && (
          <p className="text-muted-foreground text-sm">
            {t({
              description: "While the browser asks for the microphone, before a language test.",
              message: "Allow the microphone. The test ends with a call.",
            })}
          </p>
        )}
      </StatusRegion>
      <PressActions
        {...press}
        busy={press.busy || microphone.asking}
        isAgain={press.isAgain || microphone.problem !== null}
        needsMicrophone
        onPress={microphone.call}
      />
    </>
  );
}

/** Start, or what stands between the learner and it. */
export function StartActions({
  isWriting,
  needsMicrophone,
  onStart,
  refusal,
  starting,
}: {
  /** The questions are being written: Start waits where it is. */
  isWriting: boolean;
  needsMicrophone: boolean;
  onStart: () => void;
  refusal: SkillTestRefusal | null;
  starting: boolean;
}) {
  const limited = refusal && "limit" in refusal ? refusal : null;
  const limit = useLiveLimit<HelpLimit | CallLimit>(limited?.limit ?? null);

  if (limited && limit) {
    return (
      <StatusRegion>
        <Refusal refusal={limited} />
      </StatusRegion>
    );
  }

  if (refusal?.status === "plusRequired") {
    return (
      <>
        <StatusRegion>
          <Refusal refusal={refusal} />
        </StatusRegion>
        <SubscribeMainAction />
      </>
    );
  }

  const failed = !limited && !starting ? refusal : null;
  const press = { busy: starting, isAgain: failed !== null, isWriting };
  const note = failed && <Refusal refusal={failed} />;

  return needsMicrophone ? (
    <CheckedStart {...press} onStart={onStart}>
      {note}
    </CheckedStart>
  ) : (
    <>
      <StatusRegion>{note}</StatusRegion>
      <PressActions {...press} needsMicrophone={false} onPress={onStart} />
    </>
  );
}
