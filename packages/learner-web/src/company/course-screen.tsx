"use client";

import { type CompanyCourse, type CourseLesson } from "@zoonk/core/brands/lessons/company-course";
import { PageTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { COMPANY_BAR_CLASS, CompanyMain } from "./company-main";
import { getLessonHref } from "./lesson-href";
import { CourseMeter, FinishedMark } from "./lesson-row";
import { useCourseProgress } from "./use-course-progress";

function LessonLine({
  href,
  isFinished,
  isNext,
  number,
  title,
}: {
  href: string;
  isFinished: boolean;
  isNext: boolean;
  number: number;
  title: string;
}) {
  return (
    <Link
      aria-current={isNext ? "step" : undefined}
      className="press hover:bg-muted/60 focus-visible:ring-ring/50 -mx-3 flex min-h-11 items-center gap-4 rounded-lg px-3 py-2.5 text-base leading-6 outline-none [--press-scale:0.99] focus-visible:ring-3"
      href={href}
    >
      <span className="text-muted-foreground flex w-6 shrink-0 justify-end font-mono text-sm tabular-nums">
        {isFinished ? <FinishedMark /> : number}
      </span>
      <span className={cn("min-w-0 flex-1 text-pretty wrap-anywhere", isNext && "font-semibold")}>
        {title}
      </span>
    </Link>
  );
}

function useCourseLabel({ isDone, isStarted }: { isDone: boolean; isStarted: boolean }): string {
  const t = useExtracted();

  if (!isStarted) {
    return t({
      description: "[start-button] Button that starts a learning activity.",
      message: "Start",
    });
  }

  return isDone
    ? t({
        description:
          "The button of a course someone finished, which plays it from its first lesson.",
        message: "Start again",
      })
    : t("Continue");
}

function ChapterLessons({
  chapter: { lessons, title },
  finished,
  hrefOf,
  nextId,
  numbers,
  showsTitle,
}: {
  chapter: CompanyCourse["chapters"][number];
  finished: ReadonlySet<string>;
  hrefOf: (lesson: CourseLesson) => string;
  /** The lesson to go on with, once someone started. */
  nextId: string | null;
  numbers: ReadonlyMap<string, number>;
  showsTitle: boolean;
}) {
  return (
    <li className="flex flex-col gap-2">
      {showsTitle && (
        <h2 className="company-title text-section text-pretty wrap-anywhere">{title}</h2>
      )}
      <ol className="flex flex-col">
        {lessons.map((lesson) => (
          <li key={lesson.id}>
            <LessonLine
              href={hrefOf(lesson)}
              isFinished={finished.has(lesson.id)}
              isNext={lesson.id === nextId}
              number={numbers.get(lesson.id) ?? 0}
              title={lesson.title}
            />
          </li>
        ))}
      </ol>
    </li>
  );
}

/** What a course leads to, everything in it at once, and one button that starts it or goes on. */
export function CourseScreen({
  course,
  home,
  isInApp = false,
}: {
  course: CompanyCourse;
  home: string;
  isInApp?: boolean;
}) {
  const { finished, isStarted, lessons, next, parts } = useCourseProgress(course);
  const { chapters, language, line, needs, slug, title } = course;
  const numbers = new Map(lessons.map(({ id }, index) => [id, index + 1]));

  const hrefOf = (lesson: CourseLesson) =>
    getLessonHref({ courseSlug: slug, home, lessonSlug: lesson.slug });

  const [first] = lessons;
  const opens = (isStarted && next) || first;

  const label = useCourseLabel({ isDone: next === null, isStarted });

  const button = (className: string) =>
    opens && (
      <Link className={cn(buttonVariants({ size: "xl" }), className)} href={hrefOf(opens)}>
        {label}
      </Link>
    );

  return (
    <CompanyMain
      bar={
        <BottomBar className={cn(COMPANY_BAR_CLASS, "lg:hidden")}>
          <BottomBarActions>{button("w-full")}</BottomBarActions>
        </BottomBar>
      }
      className={isInApp ? "pt-2" : "pt-3 lg:pt-10"}
      isInApp={isInApp}
    >
      <div
        className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-20"
        lang={language}
      >
        <div className="flex flex-col items-start gap-4 lg:sticky lg:top-10 lg:gap-5 lg:self-start">
          <PageTitle className="lg:text-4xl lg:leading-[1.1]">{title}</PageTitle>
          {line && <p className="text-reading text-pretty lg:text-lg lg:leading-7">{line}</p>}
          {needs && <p className="text-muted-foreground text-base text-pretty">{needs}</p>}
          <CourseMeter className="w-full lg:w-44" parts={parts} />
          {button("mt-2 hidden min-w-44 lg:inline-flex")}
        </div>
        <ol className="flex min-w-0 flex-col gap-7 lg:gap-9">
          {chapters.map((chapter) => (
            <ChapterLessons
              chapter={chapter}
              finished={finished}
              hrefOf={hrefOf}
              key={chapter.id}
              nextId={isStarted ? (next?.id ?? null) : null}
              numbers={numbers}
              showsTitle={chapters.length > 1}
            />
          ))}
        </ol>
      </div>
    </CompanyMain>
  );
}
