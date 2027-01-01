"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getStopPath } from "@/lib/learning-paths";
import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type NextStop } from "@zoonk/core/schools/paths/get-paths";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import { TaskHeader, TaskHeaderBar, TaskHeaderSide } from "@zoonk/learn/_components/task-header";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import {
  type QuestionsFinishOutcome,
  type StudyAnswerOutcome,
} from "@zoonk/learn/session/session-types";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { BuddyCheer } from "../buddy/school-buddy";
import { TaskHeaderEnd } from "../safety/raised-hand";
import { SignQuestion } from "../signing/sign-question";
import { SigningChoice } from "../signing/signing-choice";
import { WorkEnd } from "../work/work-end";
import { toPracticeBlock } from "./practice-block";

const FAILED = { status: "failed" } as const;

function PracticeEnd({
  finished,
  next,
  onAgain,
  title,
}: {
  finished: FinishedLesson;
  next: NextStop;
  onAgain: () => void;
  title: string;
}) {
  const t = useExtracted();
  const [isOpening, startTransition] = useTransition();

  return (
    <div className="flex min-h-dvh flex-col">
      <TaskHeader>
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href="/today" />
          </TaskHeaderSide>
          <TaskHeaderSide align="end">
            <TaskHeaderEnd />
          </TaskHeaderSide>
        </TaskHeaderBar>
      </TaskHeader>
      <main className="flex flex-1 flex-col">
        <WorkEnd cheer={<BuddyCheer />} finished={finished} next={next} title={title} />
      </main>
      <TaskActionBar>
        <TaskActions>
          {finished.wrong > 0 && (
            <Button
              busy={isOpening}
              onClick={() => startTransition(onAgain)}
              size="lg"
              type="button"
              variant="outline"
            >
              {t("Try again")}
            </Button>
          )}
          {next ? (
            <EnterLink href={getStopPath(next)} link={SchoolLink}>
              <TaskActionLabel>{t("Next")}</TaskActionLabel>
            </EnterLink>
          ) : (
            <EnterLink href="/today" link={SchoolLink}>
              <TaskActionLabel>
                {t({
                  description: "[button] Leaves a finished lesson for the Today page.",
                  message: "Done",
                })}
              </TaskActionLabel>
            </EnterLink>
          )}
        </TaskActions>
      </TaskActionBar>
    </div>
  );
}

type PracticeProps = {
  assignmentId: string;
  /** What comes after it on the path it's on. */
  next: NextStop;
  practice: Parameters<typeof toPracticeBlock>[0]["practice"];
};

/** A teacher's practice, and once more for whoever missed something and wants to. */
export function Practice(props: PracticeProps) {
  const router = useRouter();
  const [tries, setTries] = useState(0);

  return (
    <PracticeTry
      {...props}
      key={tries}
      onAgain={() => {
        // Together, so the next try starts from questions nobody has answered.
        router.refresh();
        setTries((count) => count + 1);
      }}
    />
  );
}

/** One try in the shared question player, with a school's own end and nothing to win. */
function PracticeTry({
  assignmentId,
  next,
  onAgain,
  practice,
}: PracticeProps & { onAgain: () => void }) {
  const router = useRouter();
  const detail = useFirstValue(() => toPracticeBlock({ assignmentId, practice }));
  const [finished, setFinished] = useState<FinishedLesson | null>(null);
  const work = useRef<{ id: string } | null>(practice.workId ? { id: practice.workId } : null);
  // The same answer sent again after a lost reply is saved once.
  const sent = useRef(new Map<string, string>());

  // Nothing saves anymore, and the page itself then asks who's here.
  const askToSignIn = (said: { status: string } | null) => {
    if (said?.status === "signedOut") {
      router.refresh();
    }
  };

  const start = async () => {
    if (!work.current) {
      const started = await changeOwnWork("startPractice", { assignmentId });
      askToSignIn(started);
      work.current = started?.status === "ready" ? { id: started.data.workId } : null;
    }

    return work.current;
  };

  const answer = async ({
    answer: given,
    durationMs,
    itemId: questionId,
  }: Parameters<
    Parameters<typeof QuestionBlock>[0]["actions"]["answer"]
  >[0]): Promise<StudyAnswerOutcome> => {
    const open = await start();

    if (!open) {
      return FAILED;
    }

    const said = `${questionId}:${JSON.stringify(given)}`;
    const submissionId = sent.current.get(said) ?? crypto.randomUUID();
    sent.current.set(said, submissionId);

    const saved = await changeOwnWork("answerPractice", {
      answer: given,
      durationMs,
      questionId,
      submissionId,
      workId: open.id,
    });

    if (saved?.status !== "ready") {
      askToSignIn(saved);
      return FAILED;
    }

    const { feedback } = saved.data;
    return feedback ? { feedback, status: "answered" } : { status: "alreadyAnswered" };
  };

  const finish = async (): Promise<QuestionsFinishOutcome> => {
    const open = await start();
    const ended = open && (await changeOwnWork("finishPractice", { workId: open.id }));

    if (ended?.status !== "ready" || !ended.data.finished) {
      askToSignIn(ended);
      return FAILED;
    }

    setFinished(ended.data.finished);
    return { moment: null, status: "finished" };
  };

  return (
    <SigningChoice signing={practice.signed?.signing ?? null}>
      <QuestionBlock
        actions={{
          answer,
          continueSession: async () => false,
          finish,
          refresh: () => router.refresh(),
        }}
        detail={detail}
        end={
          finished && (
            <PracticeEnd finished={finished} next={next} onAgain={onAgain} title={practice.title} />
          )
        }
        exitHref="/today"
        hasNoHelp
        renderMenu={(questionId) => (
          <>
            <SignQuestion
              questionId={questionId}
              questions={practice.questions}
              signed={practice.signed}
            />
            <TaskHeaderEnd />
          </>
        )}
        title={practice.title}
      />
    </SigningChoice>
  );
}
