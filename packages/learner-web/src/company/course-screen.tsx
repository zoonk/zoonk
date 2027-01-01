"use client";

import { type CompanyCourse, type CourseOpening } from "@zoonk/core/brands/lessons/company-course";
import { PageTitle } from "@zoonk/learn/_components/page";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { WatchVideo } from "@zoonk/player/lesson/_components/watch-video";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { COMPANY_BAR_CLASS, CompanyMain } from "./company-main";
import { CourseLessons } from "./course-lessons";
import { getLessonHref } from "./lesson-href";
import { CourseMeter, useCourseFacts } from "./lesson-row";
import { useCourseProgress } from "./use-course-progress";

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

/** As wide as the page's first column, so it's never what a phone shows most of. */
const OPENING_WIDTHS = { computer: 416, phone: "screen" } as const;
const OPENING = { height: 9, width: 16 };

/** What people make in it, or who teaches it. */
function Opening({
  opening: { picture, video },
  title,
}: {
  opening: CourseOpening;
  title: string;
}) {
  return (
    <div className="relative w-full">
      <StillPicture
        className="w-full"
        isMain
        picture={picture}
        ratio={OPENING.width / OPENING.height}
        widths={OPENING_WIDTHS}
      />
      {video && <WatchVideo isLarge title={title} url={video.url} />}
    </div>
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
  const progress = useCourseProgress(course);
  const { isStarted, lessons, next, parts } = progress;
  const { chapters, language, line, needs, opening, slug, title } = course;
  const facts = useCourseFacts(course);
  const [first] = lessons;
  const opens = (isStarted && next) || first;

  const label = useCourseLabel({ isDone: next === null, isStarted });

  const button = (className: string) =>
    opens && (
      <Link
        className={cn(buttonVariants({ size: "xl" }), className)}
        href={getLessonHref({ courseSlug: slug, home, lessonSlug: opens.slug })}
      >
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
          <div className="text-muted-foreground flex flex-col gap-1.5 text-base">
            {needs && <p className="text-pretty">{needs}</p>}
            <p className="font-mono text-xs leading-6 tabular-nums">{facts}</p>
          </div>
          {isStarted && <CourseMeter className="w-full lg:w-44" parts={parts} />}
          {button("mt-2 hidden min-w-44 lg:inline-flex")}
          {opening && (
            <div className="w-full lg:mt-5">
              <Opening opening={opening} title={title} />
            </div>
          )}
        </div>
        <ol className="flex min-w-0 flex-col gap-7 lg:gap-9">
          {chapters.map((chapter) => (
            <li className="flex flex-col gap-2" key={chapter.id}>
              {chapters.length > 1 && (
                <h2 className="company-title text-section text-pretty wrap-anywhere">
                  {chapter.title}
                </h2>
              )}
              <CourseLessons
                course={course}
                home={home}
                lessons={chapter.lessons}
                nextId={isStarted ? (next?.id ?? null) : null}
                progress={progress}
              />
            </li>
          ))}
        </ol>
      </div>
    </CompanyMain>
  );
}
