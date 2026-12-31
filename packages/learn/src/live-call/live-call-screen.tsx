"use client";

import { LearnerBubble } from "@zoonk/ui/components/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@zoonk/ui/components/message-scroller";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type ReadingScript, inReadingScript } from "@zoonk/utils/reading-script";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { ArrowDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode } from "react";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskBody } from "../_components/task-layout";
import { formatClock } from "../_utils/clock";
import { TaskFrame } from "../shell/task-frame";
import { CallAnnouncer, CallControls, CallTurn } from "./call-control";
import { CallEndedStatus } from "./call-problem";
import { TypedReply } from "./call-reply";
import { CharacterRow } from "./character-row";
import { type LiveCall } from "./use-live-call";

const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;
const NO_BREAK_SPACE = "\u00A0";

export type CallEnding = { onRetry: () => void; state: "failed" | "saving" };

export type CallCharacter = { detail: string; name: string; place?: string };

type Spoken = {
  /** What both sides speak, so their words are read aloud in it. */
  language: string;
  /** The script this person reads it in, which what they said is shown in. */
  readingScript?: ReadingScript | null;
};

function Transcript({
  call,
  language,
  name,
  readingScript = null,
}: Spoken & { call: LiveCall; name: string }) {
  const t = useExtracted();

  return (
    <MessageScrollerContent
      aria-label={t("Conversation")}
      aria-live="off"
      className="h-auto min-h-0 gap-3"
    >
      {call.turns.map((turn, index) =>
        turn.speaker === "learner" ? (
          <LearnerBubble
            // oxlint-disable-next-line react/no-array-index-key -- Transcript bubbles are stateless and fragments have no stable ids.
            key={index}
            lang={language}
          >
            <span className="sr-only">{t("You:")} </span>
            {keepSpacedMarks(inReadingScript({ language, script: readingScript, text: turn.text }))}
          </LearnerBubble>
        ) : (
          <p
            className="text-reading max-w-[80%] self-start leading-relaxed"
            // oxlint-disable-next-line react/no-array-index-key -- Transcript bubbles are stateless and fragments have no stable ids.
            key={index}
            lang={language}
          >
            <span className="sr-only">{`${name}:`} </span>
            {keepSpacedMarks(turn.text)}
          </p>
        ),
      )}
    </MessageScrollerContent>
  );
}

function CallBody({
  call,
  character,
  ...spoken
}: Spoken & { call: LiveCall; character: CallCharacter }) {
  const t = useExtracted();

  return (
    <MessageScroller>
      {/* The scroller keeps the newest line in place; the browser's own anchoring would move it twice. */}
      <MessageScrollerViewport
        aria-label={t("Call")}
        className="bar-scroller scroll-smooth [overflow-anchor:none] motion-reduce:scroll-auto"
      >
        <TaskBody>
          <CharacterRow {...character} talking={Boolean(call.turn?.characterSpeaking)} />
          <Transcript call={call} name={character.name} {...spoken} />
        </TaskBody>
      </MessageScrollerViewport>
      <MessageScrollerButton aria-label={t("Scroll to latest")} behavior="auto">
        <ArrowDownIcon aria-hidden="true" />
      </MessageScrollerButton>
    </MessageScroller>
  );
}

function LiveDot({ live }: { live: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "me-1.5 inline-block size-2 rounded-full align-[0.05em] transition-colors duration-150 motion-reduce:transition-none",
        live ? "bg-success" : "bg-muted-foreground/40",
      )}
    />
  );
}

function CallClock({ live, remaining }: { live: boolean; remaining: number | null }) {
  const t = useExtracted();

  if (remaining === null) {
    return NO_BREAK_SPACE;
  }

  return (
    <>
      <LiveDot live={live} />
      <span className="font-sans">
        {t("{time} left", { time: formatClock(remaining * MS_PER_SECOND) })}
      </span>
    </>
  );
}

/** Null for a call that doesn't show how much of it is left. */
function useCallProgress({ call, minutes }: { call: LiveCall; minutes: number | null }) {
  const t = useExtracted();

  if (minutes === null) {
    return null;
  }

  const callSeconds = minutes * SECONDS_PER_MINUTE;
  const remaining = Math.max(0, callSeconds - call.elapsedSeconds);

  return {
    label: t({
      description: "[call-timer] Labels the timer or time progress for the current voice call.",
      message: "Call time",
    }),
    remaining,
    value: (remaining / callSeconds) * PERCENT,
  };
}

/**
 * The product fills in what's about it: `aside` (its goals), `above` (the same goals where the
 * aside has no room), the help it opens and what the wait after the call is for. `children` go
 * beside the frame, such as a sheet.
 */
export function LiveCallScreen({
  above,
  aside,
  call,
  character,
  children,
  ending = null,
  helpPopup,
  language,
  onEnd,
  onHelp,
  readingScript,
  saving,
  timedMinutes = null,
  tip,
  title,
}: {
  above?: ReactNode;
  aside?: ComponentProps<typeof TaskFrame>["aside"];
  call: LiveCall;
  character: CallCharacter;
  children?: ReactNode;
  ending?: CallEnding | null;
  onEnd: () => void;
  saving: ReactNode;
  timedMinutes?: number | null;
  title: string;
} & Spoken &
  Pick<ComponentProps<typeof CallControls>, "helpPopup" | "onHelp"> &
  Pick<ComponentProps<typeof CallTurn>, "tip">) {
  const timed = useCallProgress({ call, minutes: timedMinutes });
  const running = timed && call.turn !== null && !ending ? timed : null;
  const { name } = character;

  return (
    <MessageScrollerProvider autoScroll>
      <TaskFrame
        aside={aside}
        exitHref={null}
        fit="always"
        footer={
          <div className="lg:max-w-column flex w-full flex-col gap-3 lg:mx-auto lg:px-4">
            <CallAnnouncer
              call={call}
              ended={ending?.state === "saving"}
              name={name}
              saving={saving}
            />
            {ending ? (
              <CallEndedStatus onRetry={ending.onRetry} saving={saving} state={ending.state} />
            ) : (
              <>
                <CallTurn call={call} name={name} tip={tip} />
                <TypedReply call={call} />
                <CallControls call={call} helpPopup={helpPopup} onEnd={onEnd} onHelp={onHelp} />
              </>
            )}
          </div>
        }
        headerTitle={
          <TaskHeaderTitle
            announce={false}
            detail={
              timed ? (
                <CallClock live={call.phase === "live"} remaining={running?.remaining ?? null} />
              ) : undefined
            }
            title={title}
          />
        }
        progress={running ? { label: running.label, value: running.value } : undefined}
      >
        {above}
        <CallBody
          call={call}
          character={character}
          language={language}
          readingScript={readingScript}
        />
      </TaskFrame>
      {children}
    </MessageScrollerProvider>
  );
}
