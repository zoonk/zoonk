"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { type ExamTaskView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { PageSectionTitle } from "../../_components/page";
import { TaskAsideContent } from "../../_components/task-layout";
import { TaskFrame } from "../../shell/task-frame";
import { CharacterRow } from "../conversation/conversation-parts";
import { useTaskActivity, useTaskRoleNoun } from "./exam-speaking-labels";
import { PrepTimer } from "./prep-timer";
import { SpeakingCard } from "./speaking-card";
import { SpeakingRoleIcon, useTaskMinutes } from "./speaking-task-row";

export function useExamTaskTitle() {
  const t = useExtracted();

  return (examTask: Pick<ExamTaskView, "number" | "taskCount" | "title">) =>
    t("{exam} · Task {number} of {count}", {
      count: String(examTask.taskCount),
      exam: examTask.title,
      number: String(examTask.number),
    });
}

export function ExamTaskIntro({
  cardId,
  conversation,
  examTask,
  exitHref,
  footer,
  note,
}: {
  conversation: LanguageConversationIntro;
  cardId: string;
  examTask: ExamTaskView;
  exitHref: string;
  footer: ReactNode;
  note: ReactNode;
}) {
  const t = useExtracted();
  const title = useExamTaskTitle();
  const minutes = useTaskMinutes();
  const roleNoun = useTaskRoleNoun();
  const activity = useTaskActivity();
  const asks = activity(examTask.task);
  const heading = useRef<HTMLHeadingElement>(null);
  const { character } = conversation;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <TaskFrame
      aside={{ label: t("Your task") }}
      exitHref={exitHref}
      footer={footer}
      headerTitle={title(examTask)}
    >
      <header className="flex flex-col gap-2">
        <h1
          className="text-title text-balance outline-none"
          lang={asks === examTask.task.name ? conversation.targetLanguage : undefined}
          ref={heading}
          tabIndex={-1}
        >
          {asks}
        </h1>
      </header>

      <div className="flex items-center justify-between gap-2">
        <CharacterRow
          icon={<SpeakingRoleIcon task={examTask.task} />}
          detail={roleNoun(examTask.task.role)}
          name={character.name}
        />
        <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
          {minutes(examTask.task.minutes)}
        </span>
      </div>

      {examTask.task.prepMinutes > 0 && <PrepTimer cardId={cardId} task={examTask.task} />}

      <TaskAsideContent className="w-full">
        <PageSectionTitle className="mb-2">{t("Your task")}</PageSectionTitle>{" "}
        <SpeakingCard card={examTask.card} language={conversation.targetLanguage} />
      </TaskAsideContent>
      {note}
    </TaskFrame>
  );
}
