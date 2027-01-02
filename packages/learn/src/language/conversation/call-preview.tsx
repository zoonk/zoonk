"use client";
import {
  GenerationTimelineDescription,
  GenerationTimelineTitle,
} from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { GateWords, SubscribeMainAction } from "../../_components/subscribe-gate";
import { TaskActions } from "../../_components/task-layout";
import { WritingWait } from "../../generation/writing-wait";
import { CallIntroFooter } from "../../live-call/call-intro-footer";
import { useRefusalCopy } from "../../live-call/call-refusal-copy";
import { TaskStudyBlockSkipMenu } from "../../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton } from "../../shell/task-frame";
import { ExamTaskPreview } from "../exam-speaking/exam-task-preview";
import { CallLimitActions } from "./call-limit-message";
import { AboutCall, Situation } from "./call-situation";
import { callsCharacter } from "./calls-character";
import { CallGateNote } from "./challenge-call-gate";
import { CallIntro } from "./conversation-intro";
import { useSpeakingMockTitle } from "./conversation-labels";
import { MinuteChips } from "./minute-chips";
import { type CallPreviewPage, type CallPreviewProps, useCallPreview } from "./use-call-preview";

function PreviewActions({
  page,
  preview,
}: {
  page: CallPreviewPage;
  preview: ReturnType<typeof useCallPreview>;
}) {
  const { busy, choose, draft, limit, minutes, paused, preparing, start, state, plus } = preview;

  const { intro } = page;
  const failed = state.status === "failed";

  const t = useExtracted();
  const { callsPaused } = useRefusalCopy();
  const startStatus = failed ? "failed" : "idle";

  if (paused) {
    return <GateWords title={callsPaused.title} line={callsPaused.text} />;
  }

  if (limit) {
    return <CallLimitActions limit={limit} writing={choose && !page.call?.limit} />;
  }

  if (plus) {
    return <SubscribeMainAction />;
  }

  if (intro) {
    return (
      <CallIntroFooter
        key={minutes}
        callsCharacter={callsCharacter(intro)}
        name={intro.character.name}
        onStart={(audio) => void start(audio)}
        start={busy ? "starting" : startStatus}
      />
    );
  }

  return (
    <>
      {failed && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("The call didn’t start. Try again in a moment.")}
        </p>
      )}
      <TaskActions>
        <TaskMainButton
          busy={busy}
          disabled={choose && !draft.trim()}
          onClick={() => void preparing()}
        >
          {t("Continue")}
        </TaskMainButton>
      </TaskActions>
    </>
  );
}

export function CallPreview({
  choices = null,
  exitHref,
  page,
  resultHref,
  source,
  ...props
}: CallPreviewProps) {
  const { call, intro, mock, speakingTask } = page;
  const mockTitle = useSpeakingMockTitle();
  const noteId = useId();
  const t = useExtracted();
  const preview = useCallPreview({ ...props, page, source });

  const {
    busy,
    changeDraft,
    changeMinutes,
    choose,
    draft,
    isPractice,
    limit,
    minutes,
    onReady,
    paused,
    preparing,
    state,
  } = preview;

  const name = mock ? mockTitle(mock) : page.title;
  const title = choose ? t("What do you want to talk about?") : name;

  const menu = source.kind === "checkpoint" ? <TaskStudyBlockSkipMenu disabled={busy} /> : null;

  if (state.status === "writing" && !intro) {
    return (
      <TaskFrame exitHref={exitHref} headerTitle={title} headerEnd={menu}>
        <WritingWait
          kind={
            source.kind === "speakingMock" || source.kind === "examSpeaking"
              ? source.kind
              : "conversationCall"
          }
          writing={{ generationId: state.generationId, onReady, restart: preparing }}
        >
          <GenerationTimelineTitle>{t("Getting your call ready")}</GenerationTimelineTitle>
          <GenerationTimelineDescription>
            {t("This takes about half a minute.")}
          </GenerationTimelineDescription>
        </WritingWait>
      </TaskFrame>
    );
  }

  const footer = <PreviewActions page={page} preview={preview} />;
  const note = <CallGateNote id={noteId} kind={source.kind} locked={preview.plus} />;

  if (speakingTask) {
    return (
      <ExamTaskPreview
        conversationId={page.conversationId}
        exitHref={exitHref}
        footer={footer}
        intro={intro}
        note={note}
        resultHref={resultHref}
        speakingTask={speakingTask}
      />
    );
  }

  if (!intro) {
    return (
      <TaskFrame exitHref={exitHref} footer={footer} headerEnd={menu}>
        <h1 className="text-title text-balance">{title}</h1>
        {choose && <Situation choices={choices} onChange={changeDraft} value={draft} />}
        <AboutCall kind={source.kind} mock={mock} />
        {note}
      </TaskFrame>
    );
  }

  const lengths =
    call && isPractice && !paused && !limit
      ? [...call.minutes, ...call.plusMinutes].toSorted((first, second) => first - second)
      : [];

  return (
    <CallIntro
      conversation={intro}
      exitHref={exitHref}
      footer={footer}
      menu={menu}
      note={note}
      lengths={
        lengths.length > 0 ? (
          <MinuteChips
            choices={lengths}
            controls={noteId}
            selected={minutes}
            onChange={changeMinutes}
          />
        ) : null
      }
    />
  );
}
