"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getStopPath } from "@/lib/learning-paths";
import { type NextStop } from "@zoonk/core/schools/paths/get-paths";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import { TaskHeader, TaskHeaderBar, TaskHeaderSide } from "@zoonk/learn/_components/task-header";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { ArrowRightIcon, HomeIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { BuddyCheer } from "../buddy/school-buddy";
import { EndLabel } from "../lesson/course-end";
import { TaskHeaderEnd } from "../safety/raised-hand";
import { SignQuestion } from "../signing/sign-question";
import { SigningChoice } from "../signing/signing-choice";
import { WorkEnd } from "../work/work-end";
import { HeardPractice, listHeard } from "./heard-practice";
import { toPracticeBlock } from "./practice-block";
import { type PracticeRun, usePracticeRun } from "./use-practice-run";

function PracticeEnd({
  finished,
  isHeard = false,
  next,
  onAgain,
  title,
}: {
  finished: FinishedLesson;
  /** For a child who doesn't read yet, whose buttons are marks. */
  isHeard?: boolean;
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
        <WorkEnd cheer={<BuddyCheer />} finished={finished} title={title} />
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
              <EndLabel icon={RotateCcwIcon} isHeard={isHeard}>
                {t("Try again")}
              </EndLabel>
            </Button>
          )}
          {next ? (
            <EnterLink href={getStopPath(next)} link={SchoolLink}>
              <EndLabel icon={ArrowRightIcon} isHeard={isHeard}>
                {t("Next")}
              </EndLabel>
            </EnterLink>
          ) : (
            <EnterLink href="/today" link={SchoolLink}>
              <EndLabel icon={HomeIcon} isHeard={isHeard}>
                {t({
                  description: "[button] Leaves a finished lesson for the Today page.",
                  message: "Done",
                })}
              </EndLabel>
            </EnterLink>
          )}
        </TaskActions>
      </TaskActionBar>
    </div>
  );
}

type PracticeProps = {
  assignmentId: string;
  /** What comes after it on their path. Null for practice that's on none, or the last of it. */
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

function PracticeTry(props: PracticeProps & { onAgain: () => void }) {
  const { assignmentId, next, onAgain, practice } = props;
  const run = usePracticeRun({ assignmentId, workId: practice.workId });
  const heard = listHeard(practice.questions);

  return (
    <SigningChoice signing={practice.signed?.signing ?? null}>
      {heard ? (
        <HeardTry heard={heard} next={next} onAgain={onAgain} practice={practice} run={run} />
      ) : (
        <ReadTry {...props} run={run} />
      )}
    </SigningChoice>
  );
}

/** For a child who doesn't read yet, in the screens of their lesson. */
function HeardTry({
  heard,
  next,
  onAgain,
  practice: { questions, title },
  run,
}: Pick<PracticeProps, "next" | "practice"> & {
  heard: NonNullable<ReturnType<typeof listHeard>>;
  onAgain: () => void;
  run: PracticeRun;
}) {
  const startsAnswered = useFirstValue(() =>
    questions.map(({ answered }) => answered && answered.isCorrect),
  );

  return run.finished ? (
    <PracticeEnd finished={run.finished} isHeard next={next} onAgain={onAgain} title={title} />
  ) : (
    <HeardPractice questions={heard} run={run} startsAnswered={startsAnswered} />
  );
}

/** In the shared question player, with a school's own end and nothing to win. */
function ReadTry({
  assignmentId,
  next,
  onAgain,
  practice,
  run,
}: PracticeProps & { onAgain: () => void; run: PracticeRun }) {
  const router = useRouter();
  const detail = useFirstValue(() => toPracticeBlock({ assignmentId, practice }));
  const { finished } = run;

  return (
    <QuestionBlock
      actions={{
        answer: ({ answer, durationMs, itemId }) =>
          run.answer({ answer, durationMs, questionId: itemId }),
        continueSession: async () => false,
        finish: async () =>
          (await run.finish()) ? { moment: null, status: "finished" } : { status: "failed" },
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
  );
}
