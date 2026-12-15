"use client";

import { type SpeakingSectionView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ListGroup } from "../_components/list-group";
import { QuestionTitle } from "../_components/question-title";
import { DoneMark } from "../_components/status-mark";
import { TaskActions } from "../_components/task-layout";
import { WritingWait } from "../generation/writing-wait";
import { useTaskActivity } from "../language/exam-speaking/exam-speaking-labels";
import { useTaskMinutes } from "../language/exam-speaking/speaking-task-row";
import { LearnLink } from "../learn-link";
import { TaskMainButton } from "../shell/task-frame";
import { ClockTitle } from "./mock-clock";
import { useMockScreen } from "./mock-context";
import { MockFrame } from "./mock-frame";
import { canStartSpeaking } from "./use-speaking-start";

type SpeakingTask = SpeakingSectionView["tasks"][number];

function SpeakingTaskRow({
  number,
  task,
  next,
}: {
  number: number;
  task: SpeakingTask;
  next: boolean;
}) {
  const t = useExtracted();
  const { hrefs } = useMockScreen();
  const minutes = useTaskMinutes();
  const activity = useTaskActivity();
  const done = task.status === "completed";

  return (
    <li className="flex items-center gap-3 py-2.75">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-muted-foreground font-mono text-xs tabular-nums">
          {t("Task {number, number} · {time}", { number, time: minutes(task.minutes) })}
        </p>
        <p className="text-sm leading-snug font-medium" data-slot="list-row-title">
          {activity(task)}
        </p>
      </div>

      {done ? (
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm">
          <DoneMark />
          {t({
            description:
              "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
            id: "studyItemDone",
            message: "Done",
          })}
        </span>
      ) : (
        <LearnLink
          className={cn(
            buttonVariants({ size: "sm", variant: next ? "default" : "outline" }),
            "shrink-0",
          )}
          href={hrefs.speakingTask(task.conversationId)}
        >
          {t({
            description: "[start-button] Button that starts a learning activity.",
            message: "Start",
          })}
        </LearnLink>
      )}
    </li>
  );
}

function SpeakingPaper({ paper }: { paper: SpeakingSectionView }) {
  const t = useExtracted();
  const next = paper.tasks.find((task) => task.status !== "completed");

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {next
          ? t(
              "Each task is a live call with an examiner, as in the exam: an AI stands in for the person.",
            )
          : t("Every task is done. Hand in this section to go on.")}
      </p>

      <ListGroup as="ol">
        {paper.tasks.map((task, index) => (
          <SpeakingTaskRow key={task.key} number={index + 1} task={task} next={task === next} />
        ))}
      </ListGroup>
    </div>
  );
}

function SpeakingHandIn({ isLast, left }: { isLast: boolean; left: number }) {
  const t = useExtracted();
  const { runner } = useMockScreen();
  const [confirming, setConfirming] = useState(false);
  const label = isLast ? t("Hand in") : t("Hand in section");

  return (
    <>
      <TaskActions>
        {left > 0 ? (
          <Button
            size="xl"
            variant="outline"
            aria-haspopup="dialog"
            busy={runner.busy === "submit"}
            disabled={runner.pending}
            onClick={() => setConfirming(true)}
          >
            {label}
          </Button>
        ) : (
          <TaskMainButton
            aria-haspopup="dialog"
            busy={runner.busy === "submit"}
            disabled={runner.pending}
            onClick={() => setConfirming(true)}
          >
            {label}
          </TaskMainButton>
        )}
      </TaskActions>

      <AlertDialog onOpenChange={setConfirming} open={confirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isLast ? t("Hand in the mock exam?") : t("Hand in this section?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {left > 0
                ? t(
                    "{count, plural, one {# task isn't done,} other {# tasks aren't done,}} so this paper gets no estimate. After this, you can't do them in this mock.",
                    { count: left },
                  )
                : t("Every task is done. After this, you can't do them again in this mock exam.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep going")}</AlertDialogCancel>
            <AlertDialogAction
              enter="off"
              onClick={() => {
                setConfirming(false);
                void runner.submitSection();
              }}
            >
              {t("Hand in")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function SpeakingScreen({ deadline, section: index }: { deadline: string; section: number }) {
  const t = useExtracted();
  const { runner } = useMockScreen();
  const { sections, speaking } = runner.view;
  const section = sections[index];
  const isLast = index === sections.length - 1;
  const writing = runner.speakingWriting;

  const startable = canStartSpeaking({
    error: runner.error,
    pending: runner.pending,
    writing: writing !== null,
  });

  const footer = speaking ? (
    <SpeakingHandIn
      isLast={isLast}
      left={speaking.tasks.filter((task) => task.status !== "completed").length}
    />
  ) : (
    <TaskActions>
      <TaskMainButton
        busy={runner.busy === "startSpeaking"}
        disabled={!startable}
        onClick={() => void runner.startSpeaking()}
      >
        {t({
          description: "[start-button] Button that starts a learning activity.",
          message: "Start",
        })}
      </TaskMainButton>
    </TaskActions>
  );

  return (
    <MockFrame footer={footer} headerTitle={<ClockTitle deadline={deadline} />}>
      <div className="flex flex-col gap-4">
        <QuestionTitle>{section?.name ?? speaking?.paper ?? t("Speaking")}</QuestionTitle>

        {speaking && <SpeakingPaper paper={speaking} />}

        {!speaking && writing && (
          <WritingWait
            // A disabled Start is no choice yet, so the wait's own retry stays the filled one.
            barHasMainAction={startable}
            // Once opening the written paper failed, it opens only from Start.
            hint={runner.error ? undefined : t("Your speaking paper opens as soon as it's ready.")}
            kind="speakingPaper"
            writing={writing}
          />
        )}

        {!speaking && !writing && (
          <p className="text-muted-foreground">
            {t(
              "Each task is a live call with an examiner, as in the exam: an AI stands in for the person.",
            )}
          </p>
        )}
      </div>
    </MockFrame>
  );
}

export function MockSpeakingView() {
  const { runner } = useMockScreen();
  const { current } = runner.view;

  return current ? <SpeakingScreen deadline={current.deadline} section={current.section} /> : null;
}
