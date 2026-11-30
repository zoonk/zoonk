"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type MicrophoneProblem } from "@zoonk/ui/hooks/use-voice-recorder";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Eyebrow } from "../../_components/eyebrow";
import { PageSectionTitle } from "../../_components/page";
import { TaskAsideContent } from "../../_components/task-layout";
import { useFormatDuration } from "../../_utils/time-format";
import { TaskStudyBlockSkipMenu } from "../../session/study-block-skip-menu";
import { TaskFrame } from "../../shell/task-frame";
import { ChecklistRow, ChecklistRows } from "../checklist-rows";
import { ExamTaskIntro } from "../exam-speaking/exam-task-intro";
import { CallIntroFooter, type CallIntroFooterState } from "./call-intro-footer";
import { useConversationTitle } from "./conversation-labels";
import { CharacterRow, SoundNote } from "./conversation-parts";
import { type CallAudio, type TappedCallAudio, holdCallAudio } from "./use-call-microphone";

type CheckpointStart = "failed" | "idle" | "plusRequired" | "starting";

type CheckpointStartResult = "cancelled" | "changed" | "failed" | "plusRequired" | "ready";

export function CheckpointCallIntro({
  conversation,
  onStart,
  rereading,
}: {
  conversation: LanguageConversationIntro;
  onStart: (audio: TappedCallAudio) => Promise<CheckpointStartResult>;
  rereading: boolean;
}) {
  const [start, setStart] = useState<CheckpointStart>("idle");
  const attempt = useRef(0);

  // Activity runs this when the screen hides too, so Start is ready when it's back.
  useEffect(
    () => () => {
      attempt.current += 1;
      setStart((current) => (current === "plusRequired" ? current : "idle"));
    },
    [],
  );

  const run = async (opened: CallAudio) => {
    const audio = holdCallAudio(opened);
    const mine = attempt.current + 1;
    attempt.current = mine;
    setStart("starting");

    const result = await onStart(audio).catch(() => "failed" as const);

    if (result !== "ready") {
      audio.release();
    }

    if (mine === attempt.current && result !== "ready") {
      setStart(result === "cancelled" || result === "changed" ? "idle" : result);
    }
  };

  return (
    <CallIntro
      conversation={conversation}
      exitHref="/today"
      menu={<TaskStudyBlockSkipMenu disabled={start === "starting"} />}
      footer={
        <CallIntroFooter
          conversation={conversation}
          onStart={(audio) => void run(audio)}
          start={toFooterState({ rereading, start })}
        />
      }
    />
  );
}

function toFooterState({
  rereading,
  start,
}: {
  rereading: boolean;
  start: CheckpointStart;
}): CallIntroFooterState {
  if (rereading) {
    return "starting";
  }

  return start;
}

export function ConversationIntro({
  conversation,
  exitHref,
  locked = false,
  microphoneProblem = null,
  onStart,
}: {
  conversation: LanguageConversationView;
  exitHref: string;
  locked?: boolean;
  microphoneProblem?: MicrophoneProblem | null;
  onStart: (audio: CallAudio) => void;
}) {
  const { examTask } = conversation;

  const footer = (
    <CallIntroFooter
      conversation={conversation}
      microphoneProblem={microphoneProblem}
      onStart={onStart}
      start={locked ? "plusRequired" : "idle"}
    />
  );

  return examTask ? (
    <ExamTaskIntro
      conversation={conversation}
      examTask={examTask}
      exitHref={exitHref}
      footer={footer}
    />
  ) : (
    <CallIntro conversation={conversation} exitHref={exitHref} footer={footer} />
  );
}

function CallIntro({
  conversation,
  exitHref,
  footer,
  menu,
}: {
  conversation: LanguageConversationIntro;
  exitHref: string;
  footer: ReactNode;
  menu?: ReactNode;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const eyebrow = useConversationTitle(conversation);
  const { character } = conversation;
  const time = formatDuration(conversation.minutes);

  return (
    <TaskFrame
      aside={{ label: t("What to get across"), title: t("What to get across") }}
      exitHref={exitHref}
      footer={footer}
      headerEnd={menu}
      headerTitle={eyebrow}
    >
      <header className="flex flex-col gap-2">
        <Eyebrow className="mb-1">
          {t("{time} · Level {level}", { level: conversation.level, time })}
        </Eyebrow>
        <h1 className="text-title text-balance">{conversation.title}</h1>
        <p className="text-muted-foreground">{conversation.situation}</p>
      </header>

      <CharacterRow
        detail={t("{role} · {place}", { place: character.place, role: character.role })}
        name={character.name}
      />

      <TaskAsideContent
        aria-labelledby="call-goals"
        className="flex w-full flex-col gap-1"
        role="region"
      >
        <PageSectionTitle className="with-aside:sr-only" id="call-goals">
          {t("What to get across")}
        </PageSectionTitle>
        <ChecklistRows>
          {conversation.objectives.map((objective) => (
            <ChecklistRow
              description={objective.description}
              done={false}
              key={objective.label}
              lang={conversation.targetLanguage}
            >
              {objective.label}
            </ChecklistRow>
          ))}
        </ChecklistRows>
      </TaskAsideContent>

      <SoundNote />
    </TaskFrame>
  );
}
