"use client";

import { CallRing } from "@/components/look/call-ring";
import { type PracticeMood, type PracticePerson } from "@zoonk/core/practice/practice-person";
import { formatClock } from "@zoonk/learn/_utils/clock";
import { CallAnnouncer } from "@zoonk/learn/live-call/call-control";
import { CallEndedStatus } from "@zoonk/learn/live-call/call-problem";
import { TypedReply } from "@zoonk/learn/live-call/call-reply";
import { type CallEnding } from "@zoonk/learn/live-call/live-call-screen";
import { type LiveCall } from "@zoonk/learn/live-call/use-live-call";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { MessageScrollerProvider } from "@zoonk/ui/components/message-scroller";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getFirstName } from "@zoonk/utils/first-name";
import {
  CaptionsIcon,
  CaptionsOffIcon,
  LightbulbIcon,
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HintLine } from "./hint";
import { MoodFace } from "./mood-face";
import { ON_STAGE, PracticeStage, STAGE_END, StageMiddle } from "./practice-stage";

const FACE = "min(13.5rem, 28dvh)";

/** As far as the rings open past the face, so the bar above never cuts them on a short phone. */
const RING_ROOM = { paddingTop: `calc(${FACE} * 0.14)` };

function RoundButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      className={cn("size-16 rounded-full [&_svg]:size-6", className)}
      size="icon"
      type="button"
      variant="secondary"
      {...props}
    />
  );
}

/** Only what a phone would say, and nothing while they talk. */
function useCallLine({ call, name }: { call: LiveCall; name: string }): string | null {
  const t = useExtracted();
  const { turn } = call;

  if (call.reconnecting && call.phase !== "live") {
    return t("Reconnecting…");
  }

  if (!turn?.greeted) {
    return t("Calling {name}…", { name });
  }

  if (turn.reason === "time" && !turn.sayingGoodbye) {
    return t("Almost time. {name} will say goodbye after your answer.", { name });
  }

  return call.muted ? t("Muted") : null;
}

function Controls({
  call,
  onEnd,
  onHint,
}: {
  call: LiveCall;
  onEnd: () => void;
  onHint?: () => void;
}) {
  const t = useExtracted();
  const isOff = call.micBlocked || call.muted;

  return (
    <div className="flex items-center justify-center gap-10">
      <RoundButton
        aria-label={t("Mute")}
        aria-pressed={call.muted}
        className={call.muted ? undefined : "bg-background"}
        disabled={call.phase !== "live" || call.micBlocked}
        icon={isOff ? <MicOffIcon aria-hidden="true" /> : <MicIcon aria-hidden="true" />}
        onClick={call.toggleMute}
        style={ON_STAGE}
        variant={call.muted ? "default" : "secondary"}
      />
      <RoundButton
        aria-label={call.phase === "connecting" && !call.continuing ? t("Cancel") : t("End")}
        icon={<PhoneOffIcon aria-hidden="true" />}
        onClick={onEnd}
        variant="destructive"
      />
      {onHint && (
        <RoundButton
          aria-label={t({
            description:
              "[call-hints] The control that reveals suggested phrases during a practice call.",
            id: "callHintsHelp",
            message: "Help",
          })}
          className="bg-background"
          icon={<LightbulbIcon aria-hidden="true" />}
          onClick={onHint}
          style={ON_STAGE}
        />
      )}
    </div>
  );
}

/** The last thing each of them said, for whoever can't hear it well. */
function Captions({ call, name }: { call: LiveCall; name: string }) {
  const t = useExtracted();

  return (
    <div className="flex max-w-md flex-col gap-1.5 text-balance">
      {call.turns.slice(-2).map(({ speaker, text }, index) => (
        <p
          className={cn(
            "line-clamp-4 wrap-anywhere",
            speaker === "learner" && "text-muted-foreground text-sm",
          )}
          // oxlint-disable-next-line react/no-array-index-key -- Two lines with no state.
          key={index}
        >
          <span className="sr-only">{speaker === "learner" ? t("You:") : `${name}:`} </span>
          {text}
        </p>
      ))}
    </div>
  );
}

/** Room for what a phone would say under a name, so the face never moves as it comes and goes. */
function WhoCalls({
  children,
  line,
  name,
}: {
  children: React.ReactNode;
  line: string | null;
  name: string;
}) {
  return (
    <div className="flex min-h-28 flex-col items-center gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
      {line && <p className="text-muted-foreground text-sm">{line}</p>}
      {children}
    </div>
  );
}

/** A call that looks like one: who it is, how they take it, how long it's been and a way to hang up. */
export function CallScreen({
  call,
  ending,
  hint,
  mood,
  onEnd,
  onHint,
  person,
  saving,
}: {
  call: LiveCall;
  ending: CallEnding | null;
  hint?: string | null;
  mood: PracticeMood;
  onEnd: () => void;
  /** Left out, there are no hints. */
  onHint?: () => void;
  person: PracticePerson;
  saving: React.ReactNode;
}) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const line = useCallLine({ call, name });
  const [isReading, setIsReading] = useState(false);
  const isTalking = !ending && Boolean(call.turn?.characterSpeaking);
  // Whoever types hears nothing back but what's written.
  const isCaptioned = isReading || call.micBlocked;

  return (
    <MessageScrollerProvider>
      <PracticeStage>
        <TaskFrame
          exitHref={null}
          headerEnd={
            !call.micBlocked && (
              <Button
                aria-label={t({
                  description:
                    "A button on a call. Shows what the other person says in writing, as they say it.",
                  message: "Captions",
                })}
                aria-pressed={isReading}
                edge="end"
                icon={
                  isReading ? (
                    <CaptionsIcon aria-hidden="true" />
                  ) : (
                    <CaptionsOffIcon aria-hidden="true" />
                  )
                }
                onClick={() => setIsReading(!isReading)}
                size="icon-bar"
                variant="ghost"
              />
            )
          }
          headerTitle={
            <span
              aria-label={t({
                description:
                  "[call-timer] Labels the timer or time progress for the current voice call.",
                message: "Call time",
              })}
              className="font-mono text-sm tabular-nums"
              role="timer"
            >
              {formatClock(call.elapsedSeconds * MS_PER_SECOND)}
            </span>
          }
        >
          <StageMiddle className="gap-12" style={RING_ROOM}>
            <CallRing isSpeaking={isTalking}>
              <MoodFace isTalking={isTalking} mood={mood} person={person} size={FACE} />
            </CallRing>
            <WhoCalls name={name} line={ending ? null : line}>
              {isCaptioned && <Captions call={call} name={name} />}
            </WhoCalls>
          </StageMiddle>
          <div className="mx-auto flex w-full max-w-md flex-col gap-5" style={STAGE_END}>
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
                {hint && <HintLine hint={hint} />}
                {call.micBlocked && <TypedReply call={call} />}
                <Controls call={call} onEnd={onEnd} onHint={onHint} />
              </>
            )}
          </div>
        </TaskFrame>
      </PracticeStage>
    </MessageScrollerProvider>
  );
}
