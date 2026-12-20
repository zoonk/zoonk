"use client";

import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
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
import { MicIcon, MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useState } from "react";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { StepWayOut } from "../../components/step-way-out";
import { LessonHelpLimitNotice } from "../_components/help-limit-notice";
import { splitQuestionData } from "../_utils/lesson-aside";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonPlayerState } from "../lesson-player-state";
import { useLessonPrompt } from "../lesson-prompt";
import { ExerciseStepView } from "./exercise-step";
import { LessonAnswerField } from "./lesson-answer-field";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

function TargetText({ step }: { step: StepOf<"spokenAnswer"> }) {
  const { romanization, targetText, translation } = step.content;
  const showsTranslation = translation && translation.trim() !== targetText.trim();

  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-spoken" lang={step.content.language}>
        {targetText}
      </h2>
      {romanization && <p className="text-muted-foreground text-sm">{romanization}</p>}
      {showsTranslation && <p className="text-muted-foreground text-sm">{translation}</p>}
    </div>
  );
}

function splitIssue(issue: LessonPlayerState["checkIssue"]) {
  if (issue?.status === "missedStart" || issue?.status === "noSpeech") {
    return { limit: null, problem: issue.status };
  }

  return { limit: issue, problem: null };
}

/**
 * Recording is this step's answer, so Record and Stop take the bar's place where Check is. Checked,
 * the cue keeps its room, so "I can't talk now" under it holds its place.
 */
function RecordAnswer({ isLocked, stepId }: { isLocked: boolean; stepId: string }) {
  const t = useExtracted();
  const { actions, state } = useLessonPlayer();
  const [micProblem, setMicProblem] = useState<MicrophoneProblem | null>(null);

  const onRecorded = useCallback(
    (recording: Recording) =>
      actions.submitSpokenAnswer({ ...recording, attemptId: crypto.randomUUID(), stepId }),
    [actions, stepId],
  );

  const recorder = useVoiceRecorder({ onRecorded });
  const isRecording = recorder.status === "recording";

  const startRecording = async () => {
    setMicProblem(null);
    actions.startRecording();

    const started = await recorder.start();

    if (started === "blocked" || started === "unavailable") {
      setMicProblem(started);
    }
  };

  const take = state.failedTake;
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

  if (isLocked) {
    return <RecordCue checking recorder={recorder} />;
  }

  return (
    <>
      <RecordCue recorder={recorder} />

      <div aria-live="polite" className="empty:hidden">
        {take?.stepId === stepId && (
          <Button variant="outline" onClick={() => actions.submitSpokenAnswer(take)}>
            {t("Try sending again")}
          </Button>
        )}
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

function useAnswerMode({ onAnswer, step }: LessonStepViewProps<StepOf<"spokenAnswer">>) {
  const { actions, state } = useLessonPlayer();
  const { mode, canSpeak, hearing, presented, setCantTalk } = useLessonPrompt();
  const canListen = hearing && Boolean(step.listening?.sentence?.audioUrl);

  const switchTo = (next: { cantTalk: boolean }) => {
    onAnswer(null);

    if (!next.cantTalk && state.notice === "speakingSkipped") {
      actions.restoreSkipped();
    } else {
      setCantTalk(next.cantTalk);
    }
  };

  return { canListen, canSpeak, mode, presented, switchTo };
}

function ModeSwitch({
  answerMode,
  isLocked,
}: {
  answerMode: ReturnType<typeof useAnswerMode>;
  isLocked?: boolean;
}) {
  const t = useExtracted();
  const { canListen, canSpeak, mode, switchTo } = answerMode;

  if (!canSpeak || mode === "type") {
    return null;
  }

  if (mode === "speak") {
    const label = t("I can’t talk now");

    return (
      <StepWayOut
        disabled={isLocked}
        icon={<MicOffIcon aria-hidden="true" />}
        label={canListen ? `${label}. ${t("Listen")}` : label}
        onClick={() => switchTo({ cantTalk: true })}
      >
        {label}
      </StepWayOut>
    );
  }

  return (
    <StepWayOut
      disabled={isLocked}
      icon={<MicIcon aria-hidden="true" />}
      onClick={() => switchTo({ cantTalk: false })}
    >
      {t("I can talk now")}
    </StepWayOut>
  );
}

export function SpokenAnswerStepView(props: LessonStepViewProps<StepOf<"spokenAnswer">>) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const { answer, isLocked, onAnswer, step } = props;
  const answerMode = useAnswerMode(props);

  if (answerMode.presented.kind === "listening") {
    return <ExerciseStepView {...props} step={answerMode.presented} />;
  }

  return (
    <InteractiveStepLayout>
      <TargetText step={step} />

      {answerMode.mode === "type" && (
        <LessonAnswerField
          isLocked
          label={spoken.blocks(splitQuestionData(step.content.prompt).question)}
          onChange={(value) => onAnswer(value ? { kind: "spokenAnswer", text: value } : null)}
          value={answer?.kind === "spokenAnswer" ? answer.text : ""}
        />
      )}

      {answerMode.mode === "speak" && <RecordAnswer isLocked={isLocked} stepId={step.id} />}

      {/* Only where nothing leaves this screen out, such as the mistakes notebook. */}
      {answerMode.mode === null && !answerMode.canSpeak && (
        <p className="text-muted-foreground text-sm">{t("This device can’t record your voice.")}</p>
      )}

      <ModeSwitch answerMode={answerMode} isLocked={isLocked} />
    </InteractiveStepLayout>
  );
}
