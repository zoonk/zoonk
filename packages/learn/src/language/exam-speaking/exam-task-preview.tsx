"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import {
  type SpeakingPaperTaskView,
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
import { useCriterionGloss, useTaskRoleLabel } from "./exam-speaking-labels";
import { ExamTaskHead, ExamTaskIntro, useExamTaskTitle } from "./exam-task-intro";
import { SpeakingRoleIcon } from "./speaking-task-row";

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

function useLastTryText() {
  const t = useExtracted();

  return (
    { atLevel, nearLevel, rated }: NonNullable<SpeakingPaperTaskView["lastTry"]>,
    level: string,
  ) => {
    if (rated === 0) {
      return t("Last try: no estimate");
    }

    if (atLevel > 0) {
      return t("Last try: at {level} on {count} of {rated} criteria", {
        count: String(atLevel),
        level,
        rated: String(rated),
      });
    }

    return nearLevel > 0
      ? t("Last try: near {level} on {count} of {rated} criteria", {
          count: String(nearLevel),
          level,
          rated: String(rated),
        })
      : t("Last try: below {level}", { level });
  };
}

function LastTry({
  resultHref,
  speakingTask: { level, task },
}: {
  resultHref: (conversationId: string) => string;
  speakingTask: SpeakingTaskPreview;
}) {
  const text = useLastTryText();

  return (
    task.lastTry && (
      <ListGroup>
        <ListRowIconLink
          href={resultHref(task.lastTry.conversationId)}
          icon={<HistoryIcon />}
          title={text(task.lastTry, level)}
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
  lastTry,
  note,
  speakingTask,
}: TaskProps & { lastTry: ReactNode }) {
  const t = useExtracted();
  const format = useFormatter();
  const title = useExamTaskTitle();
  const roleName = useTaskRoleLabel();
  const gloss = useCriterionGloss();
  const preparation = usePrepFact()(speakingTask.task);
  const { criteria, role } = speakingTask.task;

  return (
    <TaskFrame exitHref={exitHref} footer={footer} headerTitle={title(speakingTask)}>
      <ExamTaskHead
        examTask={speakingTask}
        person={
          <CharacterRow
            icon={<SpeakingRoleIcon task={speakingTask.task} />}
            name={roleName(role)}
          />
        }
      />
      {preparation && (
        <p className="flex items-start gap-2 text-sm">
          <TimerIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {preparation}
        </p>
      )}
      <p className="text-muted-foreground">
        {t("Rated on {criteria}.", {
          criteria: format.list(
            criteria.map((criterion) => gloss(criterion)),
            { type: "conjunction" },
          ),
        })}
      </p>
      {lastTry}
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
  const lastTry = <LastTry resultHref={resultHref} speakingTask={props.speakingTask} />;

  return intro?.examTask && conversationId ? (
    <ExamTaskIntro
      cardId={conversationId}
      conversation={intro}
      examTask={intro.examTask}
      exitHref={props.exitHref}
      footer={props.footer}
      lastTry={lastTry}
      note={props.note}
    />
  ) : (
    <UnwrittenTask {...props} lastTry={lastTry} />
  );
}
