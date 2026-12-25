"use client";
import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { LessonSummaryIdeas } from "@zoonk/learn/_components/lesson-summary-ideas";
import { LevelTrack } from "@zoonk/learn/speech/record-cue";
import { TakePlayer } from "@zoonk/learn/speech/recording-player";
import { type Recording, type useVoiceRecorder } from "@zoonk/learn/speech/use-voice-recorder";
import { CheckIcon, MicIcon, MicOffIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { ActivityCanvas } from "../_components/activity-canvas";
import { HintButton } from "../_sandbox/hint-surface";

const LIMIT = 30;
const SECOND = 1000;
export type Take = Recording & { id: string };
export type Status = "preparing" | "ready" | "sending" | "deferred" | "noSpeech" | "failed";
export type Speak = ActivityContentFor<"speak">;

export function SpeakPreview({
  labelId,
  recorder,
}: {
  labelId: string;
  recorder?: ReturnType<typeof useVoiceRecorder>;
}) {
  const live = recorder?.status === "recording";
  const remaining = live ? Math.max(0, LIMIT - recorder.elapsedMs / SECOND) : LIMIT;

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="grid min-h-60 place-items-center">
        <div className="relative grid size-44 place-items-center">
          <svg
            className="absolute inset-0 size-full -rotate-90"
            aria-hidden="true"
            viewBox="0 0 100 100"
            fill="none"
          >
            <circle cx="50" cy="50" r="46" className="stroke-foreground/10" strokeWidth="3" />
            <circle
              cx="50"
              cy="50"
              r="46"
              className={live ? "stroke-viz-accent" : "stroke-foreground/30"}
              strokeWidth={live ? "4" : "2"}
              strokeLinecap="round"
              pathLength="1"
              strokeDasharray={`${String(remaining / LIMIT)} 1`}
            />
          </svg>
          <div className="flex w-24 flex-col items-center gap-2">
            {live && <LevelTrack live readLevel={recorder.readLevel} />}
            <span role="timer" className="text-3xl font-semibold tabular-nums">
              {`0:${String(Math.ceil(remaining)).padStart(2, "0")}`}
            </span>
          </div>
        </div>
      </div>
    </ActivityCanvas>
  );
}

export function SpeechResult({
  content,
  result,
  take,
}: {
  content: Speak;
  result: LessonStepCheckResult;
  take?: Take;
}) {
  const t = useExtracted();
  const labelId = useId();
  const heard = result.readings;

  if (heard?.kind !== "speak") {
    return null;
  }

  const { transcript, feedback } = heard;
  const start = feedback ? transcript.indexOf(feedback.quote) : -1;

  return (
    <>
      <LessonQuestion id={labelId}>{t("Your recording")}</LessonQuestion>
      <ActivityCanvas labelId={labelId}>
        <div className="flex flex-col gap-4">
          {take && <TakePlayer take={take} />}
          <p className="text-foreground text-lg font-medium wrap-anywhere empty:hidden">
            {feedback && start >= 0 ? (
              <>
                {transcript.slice(0, start)}
                <mark className="text-foreground bg-transparent underline underline-offset-2">
                  {feedback.quote}
                </mark>
                {transcript.slice(start + feedback.quote.length)}
              </>
            ) : (
              transcript
            )}
          </p>
        </div>
      </ActivityCanvas>
      {feedback ? (
        <p className="text-foreground text-lead wrap-anywhere">{feedback.explanation}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-sm">{t("Example from the lesson")}</span>
          <LessonBody>{content.fields.sample}</LessonBody>
        </div>
      )}
    </>
  );
}

export function HintLadder({
  hint,
  hints,
  next,
}: {
  hint: number;
  hints: readonly { text: string }[];
  next: () => void;
}) {
  return (
    <>
      {hint < hints.length && (
        <HintButton
          disabled={false}
          loading={false}
          offer={false}
          onClick={next}
          practice
          solution={false}
        />
      )}
      {hint > 0 && <LessonBody>{hints[hint - 1]?.text ?? ""}</LessonBody>}
    </>
  );
}

export function OpenPractice({
  content,
  unavailable,
}: {
  content: Speak | ActivityContentFor<"sketch">;
  unavailable: boolean;
}) {
  const t = useExtracted();
  const labelId = useId();
  const { lesson } = useLessonPlayerConfig();
  const microphone = unavailable ? MicOffIcon : MicIcon;
  const Icon = content.template === "sketch" ? PencilIcon : microphone;

  return (
    <>
      <div className="flex items-center gap-2">
        <CheckIcon aria-hidden="true" />
        <LessonQuestion id={labelId}>{t("Lesson complete")}</LessonQuestion>
      </div>
      <ActivityCanvas labelId={labelId}>
        <div className="flex items-center gap-3">
          <Icon aria-hidden="true" className="shrink-0" />
          <div>
            <LessonBody>{content.practice?.bridge.title ?? content.prompt}</LessonBody>
            {unavailable && <p>{t("Recording is unavailable right now.")}</p>}
          </div>
        </div>
      </ActivityCanvas>
      {lesson.summary && (
        <LessonSummaryIdeas ideas={lesson.summary.ideas.map((idea) => idea.text)} />
      )}
    </>
  );
}

export function RecordingPane({
  status,
  recorder,
  take,
  labelId,
}: {
  status: Status;
  recorder: ReturnType<typeof useVoiceRecorder>;
  take?: Take;
  labelId: string;
}) {
  const t = useExtracted();

  if (status !== "noSpeech" && status !== "sending" && status !== "deferred") {
    return <SpeakPreview labelId={labelId} recorder={recorder} />;
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <div
        role="status"
        className="flex min-h-60 flex-col items-stretch justify-center gap-4 text-center"
      >
        {status === "deferred" && take && <TakePlayer take={take} />}
        {status === "noSpeech" && (
          <>
            <div className="border-muted-foreground mx-auto w-40 border-t-2 border-dotted" />
            {t("I didn’t hear anything")}
          </>
        )}
        {status === "deferred" && t("Feedback is unavailable right now.")}
        {status === "sending" && (
          <>
            <span
              className="border-muted-foreground mx-auto size-6 rounded-full border-2 border-r-transparent motion-safe:animate-spin"
              aria-hidden="true"
            />
            {t("Transcribing…")}
          </>
        )}
      </div>
    </ActivityCanvas>
  );
}
