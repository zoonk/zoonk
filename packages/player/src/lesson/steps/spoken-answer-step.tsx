"use client";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { RecordButton } from "@zoonk/learn/speech/record-button";
import { RecordCue } from "@zoonk/learn/speech/record-cue";
import { useRecordNote } from "@zoonk/learn/speech/record-note";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { MicIcon, MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonHelpLimitNotice } from "../_components/help-limit-notice";
import { splitQuestionData } from "../_utils/lesson-aside";
import { isLanguageStep } from "../_utils/lesson-steps";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonPlayerState } from "../lesson-player-state";
import { useLessonPrompt } from "../lesson-prompt";
import { ExerciseStepView } from "./exercise-step";
import { HearYourself } from "./hear-yourself";
import { LessonAnswerField } from "./lesson-answer-field";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";
import { LineFromMemory, TargetText } from "./spoken-line";
import { type Take, useMicrophoneLine, useTake } from "./use-take";

function splitIssue(issue: LessonPlayerState["checkIssue"]) {
  if (issue?.status === "missedStart" || issue?.status === "noSpeech") {
    return { limit: null, problem: issue.status };
  }

  return { limit: issue, problem: null };
}

/** Recording is this step's answer, so Record and Stop take the bar's place where Check is. */
function RecordAnswer({ take: { micProblem, recorder, startRecording } }: { take: Take }) {
  const { state } = useLessonPlayer();
  const isRecording = recorder.status === "recording";
  const { limit, problem } = splitIssue(isRecording ? null : state.checkIssue);
  const micLine = useMicrophoneLine(micProblem);

  const note = useRecordNote({
    problem,
    recording: recorder.status === "acquiring" || isRecording,
    unavailable: micLine,
  });

  return (
    <>
      <RecordCue
        prompt={micProblem || problem === "noSpeech" ? null : undefined}
        recorder={recorder}
      />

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

  const talkOption = !isLocked && canSpeak && !screen.secondTry && mode !== "type" && (
    <DropdownMenuItem
      aria-label={
        speaking && canListen
          ? `${label}. ${t({ description: "[play-sound] A button that plays a sound.", message: "Listen" })}`
          : label
      }
      onClick={switchMode}
    >
      {speaking ? <MicOffIcon aria-hidden="true" /> : <MicIcon aria-hidden="true" />}
      {label}
    </DropdownMenuItem>
  );

  return { canSpeak, mode, presented, talkOption };
}

function SayLine({
  answer,
  answerMode: { canSpeak, mode, talkOption },
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<StepOf<"spokenAnswer">> & { answerMode: ReturnType<typeof useAnswerMode> }) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const { actions, state } = useLessonPlayer();
  const take = useTake(step.id);
  useQuestionOption(talkOption);

  const support = step.fromMemory ? (
    <LineFromMemory
      busy={isLocked || take.isRecording}
      covered={!result && !state.helped.includes(step.id)}
      onShow={() => actions.hintShown(step.id)}
      recording={take.isRecording}
      result={result}
      step={step}
    />
  ) : (
    <TargetText recording={take.isRecording} result={result} step={step} />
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

        {answer?.kind === "said" && canSpeak && (
          <HearYourself line={step.listening?.sentence?.audioUrl ?? null} take={take} />
        )}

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
    <ExerciseStepView {...props} step={answerMode.presented} talkOption={answerMode.talkOption} />
  ) : (
    <SayLine {...props} answerMode={answerMode} />
  );
}
