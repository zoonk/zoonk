"use client";

import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { StatusMark } from "../_components/status-mark";
import { TaskMeta } from "../_components/task-meta";
import { PathStageRowContent, STAGE_ROWS_CLASS, usePathStageName } from "../journey/path-stage-row";
import { OnboardingDescription } from "../onboarding/onboarding-frame";
import { TestOutcome } from "../onboarding/test-outcome";
import { useSkippedLessonsSentences } from "../plan/use-skipped-lessons-sentences";
import { type ResultUndo, useResultUndo } from "../questions/undo-button";
import { type PlacementResultPhase } from "./placement-test-phase";
import { type TestPressed } from "./test-offer";

type Course = NonNullable<PlacementResultPhase["course"]>;

function CourseLine({ course }: { course: Course }) {
  return (
    <Meter data-slot="course-line">
      <MeterFill className="bg-success" share={(course.done + course.skipped) / course.lessons} />
    </Meter>
  );
}

/**
 * What a result drew (the course's line, a language's level rows) with how many lessons the test
 * skipped under it, which the picture can't say; nothing under it when none were.
 */
export function SkippedCaption({
  children,
  className,
  lessons,
}: {
  children: React.ReactNode;
  className?: string;
  lessons: number;
}) {
  const { skipped } = useSkippedLessonsSentences();

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {children}
      {lessons > 0 && <TaskMeta facts={[skipped(lessons)]} />}
    </div>
  );
}

function NextLessonRow({ title }: { title: string }) {
  const t = useExtracted();

  return (
    <ListRow data-highlighted="">
      <ListRowLeading>
        <StatusMark status="next" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>{t("Up next")}</ListRowDescription>
      </ListRowContent>
    </ListRow>
  );
}

/** The lesson a test starts the learner on, under its stage's row as the Plan shows it. */
export function UpNextLesson({ stage = null, title }: { stage?: number | null; title: string }) {
  if (stage === null) {
    return (
      <ListGroup>
        <NextLessonRow title={title} />
      </ListGroup>
    );
  }

  return (
    <ListGroup as="ol">
      <li>
        <ListRow>
          <PathStageRowContent stage={{ number: stage, state: "current" }} />
        </ListRow>
        <div className={`border-t ${STAGE_ROWS_CLASS}`}>
          <ListGroup>
            <NextLessonRow title={title} />
          </ListGroup>
        </div>
      </li>
    </ListGroup>
  );
}

/** The main action a result offers on the Plan: the next lesson when it's known, else the way back. */
export function useResultAction({
  nextLesson,
  onboarding,
}: {
  nextLesson: { id: string; title: string } | null | undefined;
  onboarding: boolean;
}): { label: string; lessonId: string | null } {
  const t = useExtracted();

  if (onboarding) {
    return { label: t("Continue"), lessonId: null };
  }

  return nextLesson
    ? { label: t("Start lesson"), lessonId: nextLesson.id }
    : {
        label: t({
          description:
            "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
          message: "Done",
        }),
        lessonId: null,
      };
}

/** What the result says under its title, only in the two states its picture can't show. */
function ResultLead({
  held,
  lessons,
  undone,
}: {
  held: boolean;
  lessons: number;
  undone: boolean;
}) {
  const t = useExtracted();
  const sentences = useSkippedLessonsSentences();

  if (!undone && !(held && lessons === 0)) {
    return null;
  }

  return (
    <OnboardingDescription role="status">
      {undone
        ? sentences.back(lessons)
        : t("You undid these today. Answer again tomorrow to skip them.")}
    </OnboardingDescription>
  );
}

/** Where the learner starts: the next lesson's chapter, or its stage while that has no name yet. */
function useStartName({ nextLesson, stage }: PlacementResultPhase): string | null {
  const stageName = usePathStageName();
  return nextLesson?.chapter ?? (stage === null ? null : stageName(stage));
}

export function PlacementResult({
  failed,
  onDone,
  onRetake,
  onStartLesson,
  onboarding,
  pending,
  pressed,
  result,
  undo,
}: {
  failed: boolean;
  onDone: () => void;
  /** Opens the offer of a new test, from a past test's result; absent when none can start. */
  onRetake?: () => void;
  onStartLesson: (lessonId: string) => void;
  onboarding: boolean;
  /** The visit is still reading the test, or a save is out: a press now would be dropped. */
  pending: boolean;
  pressed: TestPressed;
  result: PlacementResultPhase;
  undo: ResultUndo;
}) {
  const t = useExtracted();
  const sentences = useSkippedLessonsSentences();
  const { button, pending: undoing, undone } = useResultUndo(undo);
  const startName = useStartName(result);
  const { course, lessonsSkipped } = result;
  const nextLesson = undone ? null : result.nextLesson;
  const action = useResultAction({ nextLesson: result.saved ? null : nextLesson, onboarding });
  const { lessonId } = action;
  // Undone, the start is back at the course's first lesson, which this result doesn't name.
  const place = undone ? null : startName;

  return (
    <TestOutcome
      busy={pressed === "main"}
      continueLabel={action.label}
      disabled={pending || undoing}
      failed={failed}
      lead={<ResultLead held={result.heldUntilTomorrow} lessons={lessonsSkipped} undone={undone} />}
      onContinue={lessonId ? () => onStartLesson(lessonId) : onDone}
      other={button(pending || pressed !== null)}
      subject={
        place
          ? t({
              description:
                "Over the name of the chapter a course's placement test starts the learner in.",
              message: "You start here",
            })
          : undefined
      }
      title={place ?? sentences.skipped(undone ? 0 : lessonsSkipped)}
    >
      {/* With nothing skipped the bar says it; with no start the title says it. */}
      {course && !undone && (
        <SkippedCaption className="-mt-1" lessons={place ? lessonsSkipped : 0}>
          <CourseLine course={course} />
        </SkippedCaption>
      )}

      {course && nextLesson && <UpNextLesson stage={result.stage} title={nextLesson.title} />}

      {onRetake && (
        <Button
          className="self-start"
          disabled={pending || undoing || pressed !== null}
          onClick={onRetake}
          type="button"
          variant="link"
        >
          {t({
            description:
              "A quiet action on the result of a placement test opened again from the plan: it offers a new test.",
            message: "Take the test again",
          })}
        </Button>
      )}
    </TestOutcome>
  );
}
