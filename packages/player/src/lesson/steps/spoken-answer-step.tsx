"use client";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { RecordButton } from "@zoonk/learn/speech/record-button";
import { RecordCue } from "@zoonk/learn/speech/record-cue";
import { useRecordNote } from "@zoonk/learn/speech/record-note";
import {
  type MicrophoneProblem,
  type Recording,
  useVoiceRecorder,
} from "@zoonk/learn/speech/use-voice-recorder";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { segmentWords } from "@zoonk/utils/string";
import { EyeIcon, MicIcon, MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PromptAudioAfterText } from "../../components/prompt-audio-button";
import { QuestionText } from "../../components/question-text";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { usePromptAudio } from "../../player-audio-context";
import { LessonHelpLimitNotice } from "../_components/help-limit-notice";
import { splitQuestionData } from "../_utils/lesson-aside";
import { isLanguageStep } from "../_utils/lesson-steps";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonPlayerState } from "../lesson-player-state";
import { useLessonPrompt } from "../lesson-prompt";
import { ExerciseStepView } from "./exercise-step";
import { LessonAnswerField } from "./lesson-answer-field";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

/** Wide enough to tell a short word from a long one, never which word it is. */
const WORD_WIDTHS = ["w-8", "w-12", "w-16", "w-20"] as const;
const LETTERS_PER_WIDTH = 3;

function getWordWidth(word: string) {
  const step = Math.ceil(word.length / LETTERS_PER_WIDTH) - 1;
  return WORD_WIDTHS[Math.min(Math.max(step, 0), WORD_WIDTHS.length - 1)];
}

/** One bar over each word of the line, and the button that shows it. */
function CoveredLine({
  disabled,
  onShow,
  text,
}: {
  disabled: boolean;
  onShow: () => void;
  text: string;
}) {
  const t = useExtracted();

  return (
    <>
      {segmentWords(text).map((word, index) => (
        <span
          aria-hidden="true"
          className={cn("bg-muted h-6 rounded-md", getWordWidth(word))}
          // oxlint-disable-next-line react/no-array-index-key -- A line's words are fixed and can repeat, so their place is their identity.
          key={index}
        />
      ))}

      <Button
        aria-label={t({
          description:
            "Button beside a sentence the learner has to say from memory. It shows the hidden sentence.",
          message: "Show the sentence",
        })}
        disabled={disabled}
        onClick={onShow}
        size="icon"
        variant="ghost"
      >
        <EyeIcon aria-hidden="true" className="size-5" />
      </Button>
    </>
  );
}

/**
 * The line and its sound. The sound waits while the microphone is on, or it would be in the take.
 */
function SpokenLine({
  as: Tag,
  className,
  recording,
  step,
}: {
  as: "h2" | "p";
  className: string;
  recording: boolean;
  step: StepOf<"spokenAnswer">;
}) {
  const audio = usePromptAudio();
  const { language, targetText } = step.content;

  return (
    <div className={className}>
      <Tag className="inline" lang={language}>
        {keepSpacedMarks(targetText)}
      </Tag>
      {audio && <PromptAudioAfterText audio={audio} disabled={recording} />}
    </div>
  );
}

/** A line the learner already met, asked for by its meaning. Shown, it takes the bars' place. */
function LineFromMemory({
  covered,
  onShow,
  recording,
  step,
}: {
  covered: boolean;
  onShow: () => void;
  recording: boolean;
  step: StepOf<"spokenAnswer">;
}) {
  const { prompt, romanization, targetText, translation } = step.content;

  return (
    <div className="flex flex-col gap-4">
      <QuestionText>{translation ?? prompt}</QuestionText>

      <div aria-live="polite" className="flex min-h-9 flex-wrap items-center gap-1.5">
        {covered ? (
          // Shown, the line plays, so it can't be while the microphone is on.
          <CoveredLine disabled={recording} onShow={onShow} text={targetText} />
        ) : (
          <div>
            <SpokenLine as="p" className="text-lg" recording={recording} step={step} />
            {romanization && <p className="text-muted-foreground text-sm">{romanization}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function TargetText({ recording, step }: { recording: boolean; step: StepOf<"spokenAnswer"> }) {
  const { romanization, targetText, translation } = step.content;
  const showsTranslation = translation && translation.trim() !== targetText.trim();

  return (
    <div className="flex flex-col gap-1">
      <SpokenLine as="h2" className="text-spoken" recording={recording} step={step} />
      {romanization && <p className="text-muted-foreground text-sm">{romanization}</p>}
      {showsTranslation && (
        <p className="text-muted-foreground text-sm">{keepSpacedMarks(translation)}</p>
      )}
    </div>
  );
}

function splitIssue(issue: LessonPlayerState["checkIssue"]) {
  if (issue?.status === "missedStart" || issue?.status === "noSpeech") {
    return { limit: null, problem: issue.status };
  }

  return { limit: issue, problem: null };
}

function useTake(stepId: string) {
  const { actions } = useLessonPlayer();
  const [micProblem, setMicProblem] = useState<MicrophoneProblem | null>(null);

  const onRecorded = (recording: Recording) =>
    actions.submitSpokenAnswer({ ...recording, attemptId: crypto.randomUUID(), stepId });

  const recorder = useVoiceRecorder({ onRecorded });

  const startRecording = async () => {
    setMicProblem(null);
    actions.startRecording();

    const started = await recorder.start();

    if (started === "blocked" || started === "unavailable") {
      setMicProblem(started);
    }
  };

  return {
    isRecording: recorder.status === "acquiring" || recorder.status === "recording",
    micProblem,
    recorder,
    startRecording,
  };
}

/** Recording is this step's answer, so Record and Stop take the bar's place where Check is. */
function RecordAnswer({
  take: { micProblem, recorder, startRecording },
}: {
  take: ReturnType<typeof useTake>;
}) {
  const t = useExtracted();
  const { state } = useLessonPlayer();
  const isRecording = recorder.status === "recording";
  const { limit, problem } = splitIssue(isRecording ? null : state.checkIssue);

  const micLine =
    micProblem === "blocked"
      ? t({
          description:
            "The learner blocked the microphone for Zoonk in the browser. “Record” is the label of the button that starts the recording.",
          message: "Allow the microphone in your browser settings, then press Record.",
        })
      : micProblem &&
        t({
          description:
            "The microphone couldn't start (missing, or in use by something else). “Record” is the label of the button that starts the recording.",
          message: "We can’t use your microphone. Check it, then press Record.",
        });

  const note = useRecordNote({
    problem,
    recording: recorder.status === "acquiring" || isRecording,
    unavailable: micLine,
  });

  return (
    <>
      <RecordCue prompt={micProblem ? null : undefined} recorder={recorder} />

      <div aria-live="polite" className="empty:hidden">
        {limit && <LessonHelpLimitNotice limit={limit} />}
      </div>

      <MainActionInBar note={!limit && note}>
        <RecordButton
          busy={recorder.status === "acquiring"}
          elapsedMs={recorder.elapsedMs}
          onStart={() => void startRecording()}
          onStop={recorder.stop}
          recording={isRecording}
        />
      </MainActionInBar>
    </>
  );
}

function useAnswerMode({ isLocked, onAnswer, step }: LessonStepViewProps<StepOf<"spokenAnswer">>) {
  const t = useExtracted();
  const { actions, screen, state } = useLessonPlayer();
  const { mode, canSpeak, hearing, presented, setCantTalk } = useLessonPrompt();
  const canListen = !step.fromMemory && hearing && Boolean(step.listening?.sentence?.audioUrl);
  const speaking = mode === "speak";
  const label = speaking ? t("I can’t talk now") : t("I can talk now");

  function switchMode() {
    onAnswer(null);

    if (!speaking && state.notice === "speakingSkipped") {
      actions.restoreSkipped();
    } else {
      setCantTalk(speaking);
    }
  }

  useQuestionOption(
    !isLocked &&
      canSpeak &&
      !screen.secondTry &&
      mode !== "type" &&
      presented.kind !== "listening" && (
        <DropdownMenuItem
          aria-label={speaking && canListen ? `${label}. ${t("Listen")}` : label}
          onClick={switchMode}
        >
          {speaking ? <MicOffIcon aria-hidden="true" /> : <MicIcon aria-hidden="true" />}
          {label}
        </DropdownMenuItem>
      ),
  );

  return { canSpeak, mode, presented };
}

function SayLine({
  answer,
  answerMode: { canSpeak, mode },
  isLocked,
  onAnswer,
  step,
}: LessonStepViewProps<StepOf<"spokenAnswer">> & { answerMode: ReturnType<typeof useAnswerMode> }) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const { actions, state } = useLessonPlayer();
  const take = useTake(step.id);

  const support = step.fromMemory ? (
    <LineFromMemory
      covered={!isLocked && !state.helped.includes(step.id)}
      onShow={() => actions.hintShown(step.id)}
      recording={take.isRecording}
      step={step}
    />
  ) : (
    <TargetText recording={take.isRecording} step={step} />
  );

  return (
    <InteractiveStepLayout>
      <QuestionPages support={support}>
        {mode === "type" && (
          <LessonAnswerField
            isLocked
            label={spoken.blocks(splitQuestionData(step.content.prompt).question)}
            onChange={(value) => onAnswer(value ? { kind: "spokenAnswer", text: value } : null)}
            value={answer?.kind === "spokenAnswer" ? answer.text : ""}
          />
        )}

        {mode === "speak" && !isLocked && <RecordAnswer take={take} />}

        {/* Only where nothing leaves this screen out, such as the mistakes notebook. */}
        {mode === null && !canSpeak && (
          <p className="text-muted-foreground text-sm">
            {t("This device can’t record your voice.")}
          </p>
        )}
      </QuestionPages>
    </InteractiveStepLayout>
  );
}

export function SpokenAnswerStepView(props: LessonStepViewProps<StepOf<"spokenAnswer">>) {
  const answerMode = useAnswerMode(props);

  return isLanguageStep(answerMode.presented) ? (
    <ExerciseStepView {...props} step={answerMode.presented} />
  ) : (
    <SayLine {...props} answerMode={answerMode} />
  );
}
