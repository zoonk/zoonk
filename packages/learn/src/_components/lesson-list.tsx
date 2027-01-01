"use client";

import { type ChapterLessonView } from "@zoonk/core/view-models/chapter/chapter-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CloserRowContent, type PathCloserMark } from "./closer-row";
import { LessonPlanAction } from "./lesson-plan-action";
import {
  CURRENT_ROW_CLASS,
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "./list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "./page";
import { StatusMark } from "./status-mark";

type ListedLesson = Pick<ChapterLessonView, "lessonId" | "plan" | "state" | "title" | "written"> &
  Partial<Pick<ChapterLessonView, "goalConnection">>;

const LESSONS_TITLE_ID = "lesson-list-title";

/** The lessons the plan counts, which the page's counts, time and meter describe; all of them when it counts none. */
export function getPlanLessons<Lesson extends Pick<ListedLesson, "plan">>(
  lessons: readonly Lesson[],
): readonly Lesson[] {
  const planned = lessons.filter((lesson) => lesson.plan !== "notPlanned");
  return planned.length > 0 ? planned : lessons;
}

function LessonMark({ isNext, lesson }: { isNext: boolean; lesson: ListedLesson }) {
  const t = useExtracted();

  if (lesson.state === "done") {
    return (
      <StatusMark
        label={t({
          description:
            "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
          id: "studyItemDone",
          message: "Done",
        })}
        status="done"
      />
    );
  }

  if (isNext) {
    return <StatusMark label={t("Up next")} status="next" />;
  }

  return (
    <StatusMark
      label={t({
        description: "[lesson-status] Read aloud for a lesson that comes later.",
        message: "Coming up",
      })}
      status="todo"
    />
  );
}

function LessonRow({
  href,
  isNext,
  lesson,
}: {
  href: string;
  isNext: boolean;
  lesson: ListedLesson;
}) {
  return (
    <ListRowLink
      className={cn(isNext && CURRENT_ROW_CLASS)}
      href={href}
      lessonWritten={lesson.written}
      prefetch={lesson.written ? true : "auto"}
    >
      <ListRowLeading>
        <LessonMark isNext={isNext} lesson={lesson} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(lesson.state === "done" && "text-muted-foreground")}>
            {lesson.title}
          </ListRowTitle>
          {lesson.goalConnection && (
            <ListRowDescription className="text-pretty">{lesson.goalConnection}</ListRowDescription>
          )}
        </ListRowContent>
      </ListRowBody>
    </ListRowLink>
  );
}

type ListedCloser = PathCloserMark & { afterLessonId: string };

const NO_CLOSERS: readonly ListedCloser[] = [];

function LessonRows({
  closers = NO_CLOSERS,
  lessonHref,
  lessons,
  upNext,
}: {
  closers?: readonly ListedCloser[];
  lessonHref: (lessonId: string) => string;
  lessons: readonly ListedLesson[];
  upNext: boolean;
}) {
  return (
    <ListGroup as="ol">
      {lessons.map((lesson) => [
        <li
          aria-current={upNext && lesson.state === "next" ? "step" : undefined}
          data-state={lesson.state}
          key={lesson.lessonId}
        >
          <LessonRow
            href={lessonHref(lesson.lessonId)}
            isNext={upNext && lesson.state === "next"}
            lesson={lesson}
          />
        </li>,
        ...closers
          .filter((closer) => closer.afterLessonId === lesson.lessonId)
          .map((closer) => (
            <li key={`${lesson.lessonId}:${closer.kind}`}>
              <ListRow>
                <CloserRowContent kind={closer.kind} state={closer.state} />
              </ListRow>
            </li>
          )),
      ])}
    </ListGroup>
  );
}

/** The lessons the plan leaves out, folded under the plan's, open once the learner finished one. */
function LeftOutLessons({
  lessonHref,
  lessons,
}: {
  lessonHref: (lessonId: string) => string;
  lessons: readonly ListedLesson[];
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      <Collapsible defaultOpen={lessons.some((lesson) => lesson.state === "done")}>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <ListRowIcon>
            <BookOpenIcon />
          </ListRowIcon>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{t("Not in your plan")}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{lessons.length}</ListRowTrailing>
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <div className="nested-rows flex flex-col pb-2">
            <LessonRows lessonHref={lessonHref} lessons={lessons} upNext={false} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </ListGroup>
  );
}

/**
 * The plan's lessons, then the ones it leaves out folded under them. The rows' marks say how far
 * the learner is, so the list names itself only when it isn't every lesson of the chapter.
 */
export function LessonList({
  change,
  closers,
  onChange,
  unit,
  lessonHref,
  lessons,
  upNext = false,
}: {
  lessonHref: (lessonId: string) => string;
  lessons: readonly ListedLesson[];
  change?: React.ComponentProps<typeof LessonPlanAction>["change"];
  /** What closes the lessons' blocks on the plan's path, each after the lessons it closes. */
  closers?: readonly ListedCloser[];
  onChange?: (quote: string) => Promise<boolean>;
  unit?: boolean;
  upNext?: boolean;
}) {
  const t = useExtracted();
  const shown = getPlanLessons(lessons);
  const left = lessons.filter((lesson) => !shown.includes(lesson));
  const allPlanned = lessons.every((lesson) => lesson.plan !== "notPlanned");
  const somePlanned = lessons.some((lesson) => lesson.plan !== "notPlanned");

  return (
    <PageSection aria-labelledby={LESSONS_TITLE_ID}>
      <PageSectionHeader className={cn(allPlanned && "sr-only")}>
        <PageSectionTitle id={LESSONS_TITLE_ID}>
          {allPlanned && t("Lessons")}
          {!allPlanned && (somePlanned ? t("In your plan") : t("Not in your plan"))}
        </PageSectionTitle>
      </PageSectionHeader>

      <LessonRows closers={closers} lessonHref={lessonHref} lessons={shown} upNext={upNext} />

      {left.length > 0 && <LeftOutLessons lessonHref={lessonHref} lessons={left} />}
      {change && onChange && <LessonPlanAction change={change} onChange={onChange} unit={unit} />}
    </PageSection>
  );
}
