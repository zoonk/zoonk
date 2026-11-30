"use client";

import { type ChapterLessonView } from "@zoonk/core/view-models/chapter/chapter-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";
import {
  CURRENT_ROW_CLASS,
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowNumberedTitle,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "./list-group";
import { PageSection, PageSectionDetail, PageSectionHeader, PageSectionTitle } from "./page";
import { StatusMark } from "./status-mark";

type ListedLesson = Pick<
  ChapterLessonView,
  "lessonId" | "minutes" | "plan" | "state" | "title" | "written"
>;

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
    return <StatusMark label={t("Done")} status="done" />;
  }

  if (isNext) {
    return <StatusMark label={t("Up next")} status="next" />;
  }

  return <StatusMark label={t("Coming up")} status="todo" />;
}

function LessonTrailing({ lesson }: { lesson: ListedLesson }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const duration = lesson.minutes > 0 ? formatDuration(lesson.minutes) : null;

  const anytime =
    lesson.plan === "setAside" &&
    lesson.state !== "done" &&
    t({
      description:
        "On a lesson the learner's plan still counts but gave no day: they can study it whenever they like, and Today won't bring it",
      message: "Anytime",
    });

  const parts = [anytime, duration].filter(Boolean);

  return parts.length > 0 ? <ListRowTrailing>{parts.join(" · ")}</ListRowTrailing> : null;
}

function LessonRow({
  highest,
  href,
  isNext,
  lesson,
  position,
}: {
  highest: number;
  href: string;
  isNext: boolean;
  lesson: ListedLesson;
  position: number;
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
          <ListRowNumberedTitle
            highest={highest}
            number={position}
            textClassName={cn(lesson.state === "done" && "text-muted-foreground")}
          >
            {lesson.title}
          </ListRowNumberedTitle>
        </ListRowContent>
        <LessonTrailing lesson={lesson} />
      </ListRowBody>
    </ListRowLink>
  );
}

function LessonRows({
  highest,
  lessonHref,
  lessons,
  upNext,
}: {
  /** The chapter's highest number, so both lists' titles start on one edge. */
  highest: number;
  lessonHref: (lessonId: string) => string;
  lessons: readonly { lesson: ListedLesson; position: number }[];
  upNext: boolean;
}) {
  return (
    <ListGroup as="ol">
      {lessons.map(({ lesson, position }) => (
        <li
          aria-current={upNext && lesson.state === "next" ? "step" : undefined}
          data-state={lesson.state}
          key={lesson.lessonId}
          value={position}
        >
          <LessonRow
            highest={highest}
            href={lessonHref(lesson.lessonId)}
            isNext={upNext && lesson.state === "next"}
            lesson={lesson}
            position={position}
          />
        </li>
      ))}
    </ListGroup>
  );
}

/** The lessons the plan leaves out, folded under the plan's, open once the learner finished one. */
function LeftOutLessons({
  highest,
  lessonHref,
  lessons,
}: {
  highest: number;
  lessonHref: (lessonId: string) => string;
  lessons: readonly { lesson: ListedLesson; position: number }[];
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      <Collapsible defaultOpen={lessons.some(({ lesson }) => lesson.state === "done")}>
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
            <LessonRows
              highest={highest}
              lessonHref={lessonHref}
              lessons={lessons}
              upNext={false}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </ListGroup>
  );
}

function useLessonsTitle(lessons: readonly ListedLesson[]): string {
  const t = useExtracted();

  if (lessons.every((lesson) => lesson.plan !== "notPlanned")) {
    return t("Lessons");
  }

  return lessons.some((lesson) => lesson.plan !== "notPlanned")
    ? t("In your plan")
    : t("Not in your plan");
}

/** The plan's lessons, then the ones it leaves out folded under them, each keeping its number in the chapter. */
export function LessonList({
  lessonHref,
  lessons,
  upNext = false,
}: {
  lessonHref: (lessonId: string) => string;
  lessons: readonly ListedLesson[];
  upNext?: boolean;
}) {
  const t = useExtracted();
  const title = useLessonsTitle(lessons);
  const numbered = lessons.map((lesson, index) => ({ lesson, position: index + 1 }));
  const shown = getPlanLessons(lessons);
  const listed = numbered.filter(({ lesson }) => shown.includes(lesson));
  const left = numbered.filter(({ lesson }) => !shown.includes(lesson));
  const done = shown.filter((lesson) => lesson.state === "done").length;

  return (
    <PageSection aria-labelledby={LESSONS_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={LESSONS_TITLE_ID}>{title}</PageSectionTitle>
        <PageSectionDetail>
          {t("{done, number} of {total, number}", { done, total: shown.length })}
        </PageSectionDetail>
      </PageSectionHeader>

      <LessonRows
        highest={lessons.length}
        lessonHref={lessonHref}
        lessons={listed}
        upNext={upNext}
      />

      {left.length > 0 && (
        <LeftOutLessons highest={lessons.length} lessonHref={lessonHref} lessons={left} />
      )}
    </PageSection>
  );
}

export function LessonProgress({
  lessons,
}: {
  lessons: readonly Pick<ListedLesson, "lessonId" | "state">[];
}) {
  return (
    <MeterParts as="span" data-slot="lesson-progress">
      {lessons.map((lesson) => (
        <MeterPart
          as="span"
          className={cn(lesson.state === "done" && "bg-success")}
          key={lesson.lessonId}
        />
      ))}
    </MeterParts>
  );
}
