"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { type ExamTaskView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { type ReactNode, type Ref, useEffect, useRef } from "react";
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

export function ExamTaskHead({
  examTask: { language, task },
  heading,
  person,
}: {
  examTask: Pick<ExamTaskView, "language" | "task">;
  heading?: Ref<HTMLHeadingElement>;
  person: ReactNode;
}) {
  const minutes = useTaskMinutes();
  const asks = useTaskActivity()(task);

  return (
    <>
      <h1
        className="text-title text-balance outline-none"
        lang={asks === task.name ? language : undefined}
        ref={heading}
        tabIndex={-1}
      >
        {asks}
      </h1>

      <div className="flex items-center justify-between gap-2">
        {person}
        <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
          {minutes(task.minutes)}
        </span>
      </div>
    </>
  );
}

export function ExamTaskIntro({
  cardId,
  conversation,
  examTask,
  exitHref,
  footer,
  lastResult,
  note,
}: {
  conversation: LanguageConversationIntro;
  cardId: string;
  examTask: ExamTaskView;
  exitHref: string;
  footer: ReactNode;
  lastResult?: ReactNode;
  note: ReactNode;
}) {
  const t = useExtracted();
  const title = useExamTaskTitle();
  const roleNoun = useTaskRoleNoun();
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
      <ExamTaskHead
        examTask={examTask}
        heading={heading}
        person={
          <CharacterRow
            icon={<SpeakingRoleIcon task={examTask.task} />}
            detail={roleNoun(examTask.task.role)}
            name={character.name}
          />
        }
      />

      {examTask.task.prepMinutes > 0 && <PrepTimer cardId={cardId} task={examTask.task} />}

      <TaskAsideContent className="w-full">
        <PageSectionTitle className="mb-3">{t("Your task")}</PageSectionTitle>{" "}
        <SpeakingCard card={examTask.card} language={conversation.targetLanguage} />
      </TaskAsideContent>
      {lastResult}
      {note}
    </TaskFrame>
  );
}
