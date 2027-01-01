"use client";

import { type CompanyCourse, isCourse } from "@zoonk/core/brands/lessons/company-course";
import { type NextCompanyLesson } from "@zoonk/core/brands/lessons/contract";
import { type StepContentByKind } from "@zoonk/core/library/steps/contract/step-contract";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import {
  TASK_WRAPPING_ACTION_CLASS,
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { ReturnLink } from "@zoonk/learn/shell/return-link";
import { OutsideLink } from "@zoonk/player/lesson/controls/product-action";
import { buttonVariants } from "@zoonk/ui/components/button";
import { EnterLink, type EnterLinkHostProps } from "@zoonk/ui/components/enter-button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { CourseLessons } from "./course-lessons";
import { getLessonHref } from "./lesson-href";
import { CourseMeter } from "./lesson-row";
import { type LessonVisit } from "./lesson-visit";
import { useCourseProgress } from "./use-course-progress";

export type LessonAction = NonNullable<StepContentByKind["explanation"]["action"]>;

const SECOND = {
  className: cn(
    buttonVariants({ size: "xl", variant: "outline" }),
    TASK_WRAPPING_ACTION_CLASS,
    "h-auto whitespace-normal max-lg:px-4",
  ),
  "data-slot": "question-second-action",
};

/** The next lesson takes this one's place in the history, so ✕ and Back lead to where someone came from. */
function NextLessonLink(props: EnterLinkHostProps) {
  return <Link {...props} prefetch replace />;
}

function useNextWords(title: string): string {
  const t = useExtracted();

  return t({
    description:
      "The button at the end of a company's lesson, which opens the one after it. {title} is that lesson's title.",
    message: "Next: {title}",
    values: { title },
  });
}

function MoreLink({ company, home }: { company: { name: string }; home: string }) {
  const t = useExtracted();

  return (
    <ReturnLink {...SECOND} href={home || "/"}>
      <TaskActionLabel>
        {t({
          description:
            "The second button at the end of a company's last lesson, which goes back to its page. {company} is its name.",
          message: "More from {company}",
          values: { company: company.name },
        })}
      </TaskActionLabel>
    </ReturnLink>
  );
}

type Place = { company: { name: string }; home: string; next: NextCompanyLesson | null };

/** After a lesson by itself, beside the button into the product. */
export function LessonNext({ company, home, next }: Place) {
  const words = useNextWords(next?.title ?? "");

  return next ? (
    <NextLessonLink {...SECOND} href={getLessonHref({ ...next, home })}>
      <TaskActionLabel>{words}</TaskActionLabel>
    </NextLessonLink>
  ) : (
    <MoreLink company={company} home={home} />
  );
}

function End({
  actions,
  children,
  title,
}: {
  actions: React.ReactNode;
  children?: React.ReactNode;
  /** What's done. Null where a list ticks it. */
  title: string | null;
}) {
  return (
    <>
      <TaskBody>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <DoneMark className="size-12" />
          {title && <p className="text-title text-balance">{title}</p>}
          {children}
        </div>
      </TaskBody>
      <TaskActionBar>{actions}</TaskActionBar>
    </>
  );
}

/** How many lessons before the one just finished, and after it, say where in the course it was. */
const AROUND = { after: 2, before: 1 };

/** Where a course goes on from, and where it ends: in the product, for whoever has all of it. */
function CourseLessonEnd({
  action,
  course,
  lessonId,
  visit,
  ...place
}: Place & {
  action: LessonAction | null;
  course: CompanyCourse;
  lessonId: string;
  visit: LessonVisit | null;
}) {
  const { company, home, next } = place;
  const progress = useCourseProgress(course);
  const at = progress.lessons.findIndex(({ id }) => id === lessonId);
  const words = useNextWords(next?.title ?? "");
  const main = { className: TASK_WRAPPING_ACTION_CLASS, size: "xl" as const };
  const opens = action && { href: action.url, onClick: visit?.goOn };

  const second = next ? (
    opens && (
      <OutsideLink {...SECOND} {...opens}>
        <TaskActionLabel>{action.label}</TaskActionLabel>
      </OutsideLink>
    )
  ) : (
    <MoreLink company={company} home={home} />
  );

  return (
    <End
      actions={
        <TaskActions secondary={second}>
          {next && (
            <EnterLink {...main} href={getLessonHref({ ...next, home })} link={NextLessonLink}>
              <TaskActionLabel>{words}</TaskActionLabel>
            </EnterLink>
          )}
          {!next && opens && (
            <EnterLink {...main} {...opens} link={OutsideLink}>
              <TaskActionLabel>{action.label}</TaskActionLabel>
            </EnterLink>
          )}
        </TaskActions>
      }
      title={next ? null : course.title}
    >
      <CourseMeter className="w-44" parts={progress.parts} />
      {next && (
        <div className="mt-2 w-full max-w-sm text-start" lang={course.language}>
          <CourseLessons
            course={course}
            home={home}
            lessons={progress.lessons.slice(Math.max(0, at - AROUND.before), at + 1 + AROUND.after)}
            nextId={progress.lessons[at + 1]?.id ?? null}
            progress={progress}
          />
        </div>
      )}
    </End>
  );
}

export function LessonEnd({
  course,
  title,
  ...props
}: React.ComponentProps<typeof CourseLessonEnd> & { title: string }) {
  return isCourse(course) ? (
    <CourseLessonEnd {...props} course={course} />
  ) : (
    <End
      actions={
        <TaskActions>
          <LessonNext {...props} />
        </TaskActions>
      }
      title={title}
    />
  );
}
