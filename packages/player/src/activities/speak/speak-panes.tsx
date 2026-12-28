"use client";
import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { LessonSummaryIdeas } from "@zoonk/learn/_components/lesson-summary-ideas";
import { LevelTrack } from "@zoonk/learn/speech/record-cue";
import { TakePlayer } from "@zoonk/learn/speech/recording-player";
import { type Recording, type useVoiceRecorder } from "@zoonk/learn/speech/use-voice-recorder";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon, MicIcon, MicOffIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { ActivityCanvas } from "../_components/activity-canvas";
import { MarkedWords, WritingFeedback } from "../_components/writing-feedback";
import { HintButton } from "../_sandbox/hint-surface";

const LIMIT = 30;
const SECOND = 1000;
export type Take = Recording & { id: string };
export type Status = "preparing" | "ready" | "sending" | "deferred" | "noSpeech" | "failed";
export type Speak = ActivityContentFor<"speak">;

const STAGE_CLASS = "grid min-h-48 place-items-center";

/** The learner's voice as it comes in, inside the time left, which empties around it. */
function LiveVoice({ recorder }: { recorder: ReturnType<typeof useVoiceRecorder> }) {
  const remaining = Math.max(0, LIMIT - recorder.elapsedMs / SECOND);

  return (
    <div className="relative grid size-32 place-items-center">
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full -rotate-90"
        fill="none"
        viewBox="0 0 100 100"
      >
        <circle className="stroke-foreground/10" cx="50" cy="50" r="47" strokeWidth="5" />
        <circle
          className="stroke-viz-accent"
          cx="50"
          cy="50"
          pathLength="1"
          r="47"
          strokeDasharray={`${String(remaining / LIMIT)} 1`}
          strokeLinecap="round"
          strokeWidth="5"
        />
      </svg>
      <div className="flex w-20">
        <LevelTrack live readLevel={recorder.readLevel} />
      </div>
      <span className="sr-only" role="timer">
        {`0:${String(Math.ceil(remaining)).padStart(2, "0")}`}
      </span>
    </div>
  );
}

/**
 * One microphone to press, and then the learner's voice in its place. The bar's action does the
 * same, so this one stays out of a keyboard's way.
 */
export function RecordingPane({
  busy,
  labelId,
  onPress,
  recorder,
  status,
  take,
}: {
  busy: boolean;
  labelId: string;
  onPress: () => void;
  recorder: ReturnType<typeof useVoiceRecorder>;
  status: Status;
  take?: Take;
}) {
  const t = useExtracted();
  const live = recorder.status === "recording";

  if (status === "deferred") {
    return (
      <ActivityCanvas labelId={labelId}>
        <div className="flex min-h-48 flex-col justify-center gap-4 text-center" role="status">
          {take && <TakePlayer take={take} />}
          {t("Feedback is unavailable right now.")}
        </div>
      </ActivityCanvas>
    );
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <div className={STAGE_CLASS}>
        {live ? (
          <LiveVoice recorder={recorder} />
        ) : (
          <Button
            aria-hidden="true"
            busy={status === "sending"}
            className="size-32 rounded-full [&_svg]:size-12!"
            disabled={busy && status !== "sending"}
            onClick={onPress}
            tabIndex={-1}
            variant="outline"
          >
            <MicIcon />
          </Button>
        )}
      </div>
      <p className="text-center text-sm empty:hidden" role="status">
        {status === "noSpeech" && t("I didn’t hear anything")}
        {status === "sending" && <span className="sr-only">{t("Transcribing…")}</span>}
      </p>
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

  return (
    <>
      <LessonQuestion id={labelId}>{t("Your recording")}</LessonQuestion>
      <ActivityCanvas className="gap-4 bg-transparent p-0" labelId={labelId}>
        {take && <TakePlayer take={take} />}
        <p className="text-foreground text-lg font-medium wrap-anywhere empty:hidden">
          <MarkedWords feedback={heard.feedback} text={heard.transcript} />
        </p>
      </ActivityCanvas>
      <WritingFeedback feedback={heard.feedback} sample={content.fields.sample} />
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
