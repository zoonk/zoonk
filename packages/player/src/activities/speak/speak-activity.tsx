"use client";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionBar, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { LESSON_PRIMARY_ID, pressKeepingFocus } from "../../lesson/_utils/lesson-focus";
import { LessonStepActions } from "../../lesson/lesson-step-actions";
import { HintButton } from "../_sandbox/hint-surface";
import { OpenPractice, RecordingPane, type Speak, SpeakPreview, SpeechResult } from "./speak-panes";
import { type Props, usePractice } from "./use-practice";

type Session = ReturnType<typeof usePractice>;

function PracticeContent({ session, content }: { session: Session; content: Speak }) {
  const t = useExtracted();
  const labelId = useId();

  const {
    bridge,
    canDefer,
    hint,
    recorder,
    result,
    returning,
    setHint,
    status,
    take,
    unavailable,
  } = session;

  const { practice } = content;

  if (returning) {
    return <OpenPractice content={content} unavailable={unavailable} />;
  }

  if (result) {
    return <SpeechResult content={content} result={result} take={take} />;
  }

  if (bridge && practice) {
    return (
      <>
        <Eyebrow>{t("In practice")}</Eyebrow>
        <LessonQuestion id={labelId}>{practice.bridge.title ?? content.prompt}</LessonQuestion>
        <LessonBody>{practice.bridge.text}</LessonBody>
        <SpeakPreview labelId={labelId} />
      </>
    );
  }

  return (
    <>
      <LessonQuestion id={labelId}>{content.prompt}</LessonQuestion>
      <LessonBody>{content.fields.situation}</LessonBody>
      <RecordingPane labelId={labelId} status={status} take={take} recorder={recorder} />
      {recorder.status === "denied" && <p role="alert">{t("Microphone unavailable")}</p>}
      {canDefer && practice && (
        <>
          {hint < practice.hints.length && (
            <HintButton
              disabled={false}
              loading={false}
              offer={false}
              onClick={() => setHint(hint + 1)}
              practice
              solution={false}
            />
          )}
          {hint > 0 && <LessonBody>{practice.hints[hint - 1]?.text ?? ""}</LessonBody>}
        </>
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
    bridge,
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
    } else if (unavailable && !retry) {
      actions.skipSteps([stepId]);
    } else if (retry) {
      setRetry(false);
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

    if (bridge) {
      return t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      });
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
    } else if (bridge) {
      actions.startPractice();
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

    if (!canDefer) {
      return null;
    }

    return (
      <QuestionSecondAction
        onClick={() => {
          if (reopened) {
            dismiss?.();
          } else if (retry) {
            setRetry(false);
          } else {
            setStatus("preparing");
            void send("defer");
          }
        }}
      >
        {t("Not now")}
      </QuestionSecondAction>
    );
  };

  return (
    <>
      <div className="flex flex-1 flex-col" data-slot="lesson-screen">
        <InteractiveStepLayout>
          <PracticeContent session={session} content={content} />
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
