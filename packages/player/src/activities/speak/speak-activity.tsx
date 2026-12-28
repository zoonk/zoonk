"use client";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { TaskActionBar, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonContext, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { LESSON_PRIMARY_ID, pressKeepingFocus } from "../../lesson/_utils/lesson-focus";
import { LessonStepActions } from "../../lesson/lesson-step-actions";
import { HintLadder, OpenPractice, RecordingPane, type Speak, SpeechResult } from "./speak-panes";
import { type Props, usePractice } from "./use-practice";

type Session = ReturnType<typeof usePractice>;

function PracticeContent({
  content,
  onPress,
  session,
}: {
  content: Speak;
  onPress: () => void;
  session: Session;
}) {
  const t = useExtracted();
  const labelId = useId();

  const { busy, hint, isStuck, recorder, result, returning, setHint, status, take, unavailable } =
    session;

  const { practice } = content;

  if (returning) {
    return <OpenPractice content={content} unavailable={unavailable} />;
  }

  if (result) {
    return <SpeechResult content={content} result={result} take={take} />;
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <LessonContext>{content.fields.situation}</LessonContext>
        <LessonQuestion id={labelId}>{content.prompt}</LessonQuestion>
      </div>
      <RecordingPane
        busy={busy}
        labelId={labelId}
        onPress={onPress}
        recorder={recorder}
        status={status}
        take={take}
      />
      {recorder.status === "denied" && <p role="alert">{t("Microphone unavailable")}</p>}
      {isStuck && practice && (
        <HintLadder hint={hint} hints={practice.hints} next={() => setHint(hint + 1)} />
      )}
    </>
  );
}

export function SpeakScreen(props: Props) {
  const { stepId, content, reopened, dismiss } = props;
  const session = usePractice(props);

  const {
    actions,
    screen,
    busy,
    canDefer,
    failed,
    live,
    recorder,
    result,
    retry,
    returning,
    send,
    setHint,
    setOpened,
    setRetry,
    setStatus,
    setTake,
    silence,
    status,
    take,
    unavailable,
  } = session;

  const t = useExtracted();

  const finish = () => {
    if (dismiss) {
      dismiss();
    } else if (retry) {
      setRetry(false);
    } else if (unavailable && !result) {
      actions.skipSteps([stepId]);
    } else {
      actions.continue();
    }
  };

  const label = () => {
    if (status === "sending") {
      return t("Transcribing…");
    }

    if (returning && unavailable) {
      return t("Close");
    }

    if (result || unavailable) {
      return t("Continue");
    }

    if (failed) {
      return t("Try again");
    }

    if (returning) {
      return t("Open practice");
    }

    if (live) {
      return t("Stop");
    }

    return silence ? t("Record again") : t("Record");
  };

  const press = () => {
    if (result || unavailable) {
      finish();
    } else if (failed) {
      setStatus(take ? "sending" : "preparing");
      void send(take ? "record" : "prepare", take);
    } else if (returning) {
      setOpened(true);
    } else if (live) {
      recorder.stop();
    } else {
      setStatus("ready");
      void recorder.start();
    }
  };

  const secondary = () => {
    if (result && !reopened) {
      return (
        <QuestionSecondAction
          onClick={() => {
            setStatus("preparing");
            setTake(undefined);
            setRetry(true);
            setHint(0);
          }}
        >
          {t("Try again")}
        </QuestionSecondAction>
      );
    }

    if (returning && !unavailable) {
      return <QuestionSecondAction onClick={dismiss}>{t("Review lesson")}</QuestionSecondAction>;
    }

    return null;
  };

  const leave = () => {
    if (reopened) {
      dismiss?.();
    } else if (retry) {
      setRetry(false);
    } else {
      setStatus("preparing");
      void send("defer");
    }
  };

  // Off the way to the work, so it waits in the header's menu, as on every screen answered out loud.
  useQuestionOption(
    canDefer && (
      <DropdownMenuItem onClick={leave}>
        <MicOffIcon aria-hidden="true" />
        {t("I can’t talk now")}
      </DropdownMenuItem>
    ),
  );

  return (
    <>
      <div className="flex flex-1 flex-col" data-slot="lesson-screen">
        <InteractiveStepLayout>
          <PracticeContent content={content} onPress={press} session={session} />
          {failed && <p role="alert">{t("Something went wrong. Try again.")}</p>}
        </InteractiveStepLayout>
      </div>
      <TaskActionBar>
        <LessonStepActions
          backEnabled={!busy && !live && (Boolean(reopened) || screen.canGoBack)}
          onBack={dismiss ?? actions.goBack}
          secondary={secondary()}
        >
          <EnterButton
            busy={busy}
            enter={busy ? "off" : "bound"}
            id={LESSON_PRIMARY_ID}
            onClick={(event) => pressKeepingFocus(event, press)}
          >
            <TaskActionLabel>{label()}</TaskActionLabel>
          </EnterButton>
        </LessonStepActions>
      </TaskActionBar>
    </>
  );
}
