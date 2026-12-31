"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import {
  type SpeakingTaskPreview,
  type SpeakingTaskView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { HistoryIcon, TimerIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type ReactNode } from "react";
import { ListGroup, ListRowIconLink } from "../../_components/list-group";
import { useFormatDuration } from "../../_utils/time-format";
import { TaskFrame } from "../../shell/task-frame";
import { CharacterRow } from "../conversation/conversation-parts";
import { useTaskRoleLabel } from "./exam-speaking-labels";
import { ExamTaskHead, ExamTaskIntro, useExamTaskTitle } from "./exam-task-intro";
import { SpeakingRoleIcon } from "./speaking-task-row";
import { LevelScore } from "./your-calls";

function usePrepFact() {
  const t = useExtracted();
  const format = useFormatter();
  const formatDuration = useFormatDuration();

  return function prepFact(task: SpeakingTaskView): string | null {
    if (task.prepMinutes <= 0) {
      return null;
    }

    return task.prepShared
      ? t({
          description:
            "Time the learner gets to prepare before answering these speaking exam tasks. {tasks} lists task numbers.",
          message: "{time} to prepare tasks {tasks}",
          values: {
            tasks: format.list(task.prepShared.tasks.map(String), { type: "conjunction" }),
            time: formatDuration(Math.round(task.prepShared.minutes)),
          },
        })
      : t({
          description: "Time the learner gets to prepare before answering a speaking exam task.",
          message: "{time} to prepare",
          values: { time: formatDuration(Math.round(task.prepMinutes)) },
        });
  };
}

function LastResult({
  resultHref,
  speakingTask: {
    level,
    task: { lastTry },
  },
}: {
  resultHref: (conversationId: string) => string;
  speakingTask: SpeakingTaskPreview;
}) {
  const t = useExtracted();

  return (
    lastTry && (
      <ListGroup>
        <ListRowIconLink
          href={resultHref(lastTry.conversationId)}
          icon={<HistoryIcon />}
          title={t("Last result")}
          trailing={<LevelScore {...lastTry} level={level} />}
        />
      </ListGroup>
    )
  );
}

type TaskProps = {
  exitHref: string;
  footer: ReactNode;
  note: ReactNode;
  speakingTask: SpeakingTaskPreview;
};

function UnwrittenTask({
  exitHref,
  footer,
  lastResult,
  note,
  speakingTask,
}: TaskProps & { lastResult: ReactNode }) {
  const title = useExamTaskTitle();
  const roleName = useTaskRoleLabel();
  const preparation = usePrepFact()(speakingTask.task);

  return (
    <TaskFrame exitHref={exitHref} footer={footer} headerTitle={title(speakingTask)}>
      <ExamTaskHead
        examTask={speakingTask}
        person={
          <CharacterRow
            icon={<SpeakingRoleIcon task={speakingTask.task} />}
            name={roleName(speakingTask.task.role)}
          />
        }
      />
      {preparation && (
        <p className="flex items-start gap-2 text-sm">
          <TimerIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {preparation}
        </p>
      )}
      {lastResult}
      {note}
    </TaskFrame>
  );
}

export function ExamTaskPreview({
  conversationId,
  intro,
  resultHref,
  ...props
}: TaskProps & {
  conversationId?: string | null;
  intro: LanguageConversationIntro | null;
  resultHref: (conversationId: string) => string;
}) {
  const lastResult = <LastResult resultHref={resultHref} speakingTask={props.speakingTask} />;

  return intro?.examTask && conversationId ? (
    <ExamTaskIntro
      cardId={conversationId}
      conversation={intro}
      examTask={intro.examTask}
      exitHref={props.exitHref}
      footer={props.footer}
      lastResult={lastResult}
      note={props.note}
    />
  ) : (
    <UnwrittenTask {...props} lastResult={lastResult} />
  );
}
