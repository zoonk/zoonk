"use client";
import {
  type CallPage,
  type CallPreparation,
  type CallSource,
} from "@zoonk/core/language/conversations/call-page-contract";
import {
  GenerationTimelineDescription,
  GenerationTimelineTitle,
} from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { useId, useRef, useState } from "react";
import { type CallLimit, received, useLiveLimit } from "../../_components/help-limit-notice";
import { GateWords, SubscribeMainAction } from "../../_components/subscribe-gate";
import { TaskActions } from "../../_components/task-layout";
import { WritingWait } from "../../generation/writing-wait";
import { CallIntroFooter } from "../../live-call/call-intro-footer";
import { useRefusalCopy } from "../../live-call/call-refusal-copy";
import { useCallLeave } from "../../live-call/use-call-leave";
import {
  type CallAudio,
  type TappedCallAudio,
  holdCallAudio,
} from "../../live-call/use-call-microphone";
import { TaskStudyBlockSkipMenu } from "../../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton } from "../../shell/task-frame";
import { useTaskActivity } from "../exam-speaking/exam-speaking-labels";
import { ExamTaskIntro } from "../exam-speaking/exam-task-intro";
import { CallLimitActions } from "./call-limit-message";
import { CallTopics, Situation } from "./call-situation";
import { callsCharacter } from "./calls-character";
import { CallGateNote } from "./challenge-call-gate";
import { CallIntro } from "./conversation-intro";
import { MinuteChips } from "./minute-chips";

type Refusal =
  | { status: "failed" | "callsPaused" | "plusRequired" }
  | { status: "limit"; limit: CallLimit };

type Outcome =
  | Refusal
  | { status: "ready" | "changed" | "cancelled" }
  | { status: "writing"; generationId: string };

export type Preview = Pick<CallPage, "title" | "topics" | "intro"> &
  Partial<Pick<CallPage, "activity" | "call" | "conversationId" | "previewId" | "plusRequired">>;

type PreviewProps = {
  page: Preview;
  source: CallSource;
  exitHref: string;
  onStart: (input: { audio: TappedCallAudio; minutes: number }) => Promise<Outcome>;
  prepare: (body: CallPreparation) => Promise<Outcome>;
  reread: (scenarioId?: string) => void;
  rereading: boolean;
};

function PreviewActions({
  page,
  preview,
}: {
  page: Preview;
  preview: ReturnType<typeof usePreview>;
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
          {t("Get the call ready")}
        </TaskMainButton>
      </TaskActions>
    </>
  );
}

function usePreview({ onStart, page, prepare, reread, rereading, source }: PreviewProps) {
  const { call, intro } = page;
  const [minutes, setMinutes] = useState(call?.defaultMinutes ?? intro?.minutes ?? 0);
  const [draft, setDraft] = useState("");
  const saved = useRef<CallPreparation | null>(null);
  const [state, setState] = useState<Outcome | { status: "idle" | "starting" }>({ status: "idle" });
  const generation = useRef(0);

  useCallLeave(() => {
    generation.current += 1;

    setState((current) =>
      current.status === "starting" || current.status === "writing" ? { status: "idle" } : current,
    );
  });

  const choose = source.kind === "personal" && !source.scenarioId;
  const isPractice = source.kind === "practice" || source.kind === "personal";

  const preparing = async () => {
    const mine = generation.current;

    if (!saved.current) {
      saved.current = choose
        ? { ...source, scenarioId: crypto.randomUUID(), situation: draft.trim() }
        : source;
    }

    const request = saved.current;
    setState({ status: "starting" });
    const result = await prepare(request).catch(() => ({ status: "failed" }) as const);

    if (generation.current !== mine) {
      return;
    }

    if (result.status === "ready") {
      reread(request.scenarioId);
      setState({ status: "idle" });
      return;
    }

    setState(result.status === "limit" ? { ...result, limit: received(result.limit) } : result);
  };

  const start = async (opened: CallAudio) => {
    const audio = holdCallAudio(opened);
    const mine = generation.current;
    setState({ status: "starting" });
    const result = await onStart({ audio, minutes }).catch(() => ({ status: "failed" }) as const);

    if (result.status !== "ready") {
      audio.release();
    }

    if (generation.current !== mine) {
      return;
    }

    if (result.status === "changed") {
      reread();
    }

    setState(result.status === "limit" ? { ...result, limit: received(result.limit) } : result);
  };

  const limit = useLiveLimit(state.status === "limit" ? state.limit : (call?.limit ?? null));
  const paused = call?.paused || state.status === "callsPaused";
  const busy = state.status === "starting" || rereading;

  const plus =
    !paused &&
    !limit &&
    Boolean(
      page.plusRequired ||
      state.status === "plusRequired" ||
      (isPractice && call?.plusMinutes.includes(minutes)),
    );

  function changeDraft(text: string) {
    if (!busy) {
      setDraft(text);
      saved.current = null;
    }
  }

  function changeMinutes(next: number) {
    if (!busy) {
      setMinutes(next);
      setState({ status: "idle" });
    }
  }

  return {
    busy,
    changeDraft,
    changeMinutes,
    choose,
    draft,
    isPractice,
    limit,
    minutes,
    onReady: () => reread(saved.current?.scenarioId),
    paused,
    plus,
    preparing,
    start,
    state,
  };
}

function useTopics(page: Preview) {
  const activity = useTaskActivity();

  return page.activity
    ? [activity({ activity: page.activity, name: page.topics[0] ?? page.title })]
    : page.topics;
}

export function CallPreview(props: PreviewProps) {
  const { source, exitHref, page } = props;
  const { call, intro } = page;
  const topics = useTopics(page);
  const noteId = useId();
  const t = useExtracted();
  const preview = usePreview(props);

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

  const title = choose ? t("Choose a situation") : page.title;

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

  if (!intro) {
    return (
      <TaskFrame exitHref={exitHref} footer={footer} headerEnd={menu}>
        <h1 className="text-title text-balance">{title}</h1>
        {choose && <Situation value={draft} onChange={changeDraft} />}
        {(source.kind === "speakingMock" || source.kind === "examSpeaking") &&
          topics.length > 0 && <CallTopics topics={topics} />}
        {source.kind === "practice" && (
          <p className="text-muted-foreground">
            {t("A short voice call with an AI character, about this unit.")}
          </p>
        )}
        {note}
      </TaskFrame>
    );
  }

  if (intro.examTask && page.conversationId) {
    return (
      <ExamTaskIntro
        cardId={page.conversationId}
        conversation={intro}
        examTask={intro.examTask}
        exitHref={exitHref}
        footer={footer}
        note={note}
      />
    );
  }

  const choices =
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
        choices.length > 0 ? (
          <MinuteChips
            choices={choices}
            controls={noteId}
            selected={minutes}
            onChange={changeMinutes}
          />
        ) : null
      }
    />
  );
}
