import { StepList, type StepListItem } from "@/components/public/step-list";
import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { ROUTE_ROWS_CLASS, RouteMark, RouteTitle } from "@zoonk/learn/_components/route-line";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";

const FIRST_LESSONS = 3;

const PLAN_BODY_CLASS =
  "grid grid-cols-1 gap-9 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @3xl:gap-x-16";

function renderBig(chunks: ReactNode) {
  const parts: unknown[] = Array.isArray(chunks) ? chunks : [chunks];
  const text = parts.filter((part) => typeof part === "string").join("");

  return (
    <BigQuantity className="text-foreground text-[2.5rem] sm:text-[3.5rem]">{text}</BigQuantity>
  );
}

type Chapter = LibraryOutline["levels"][number]["chapters"][number];

async function FirstLessons({ chapter }: { chapter: Chapter }) {
  const t = await getExtracted();
  const minutesText = await getMinutesFormatter();

  const steps: StepListItem[] = chapter.lessons
    .slice(0, FIRST_LESSONS)
    .map((lesson) => ({
      id: lesson.id,
      kind: "lesson",
      minutes: lesson.estimatedMinutes,
      state: "ahead",
      title: lesson.title,
    }));

  return (
    // From `@3xl` it's the plan's second column, off the route's edge.
    <div className="flex min-w-0 flex-col @3xl:[--row-indent:0px]">
      <p className="text-reading mb-2 font-semibold">
        {t({
          description: "Heading over the first few lessons a new learner of this course studies.",
          message: "Your first lessons",
        })}
      </p>

      <StepList minutesText={minutesText} steps={steps} />
    </div>
  );
}

/** How many lessons the course has and the first ones: an example, before anyone's level is known. */
export async function CoursePlanWindow({
  className,
  firstChapter,
  lessonCount,
  onRoute = false,
  titleId,
}: {
  className?: string;
  firstChapter: Chapter;
  lessonCount: number;
  onRoute?: boolean;
  titleId: string;
}) {
  const t = await getExtracted();

  const title = t({
    description:
      "Heading on a course's page: the learner studies the course in small groups of lessons.",
    message: "A few lessons at a time",
  });

  return (
    <div
      className={cn(
        "@container flex min-w-0 flex-col gap-7",
        ROUTE_ROWS_CLASS,
        // From `xl` it sits beside the hero, off the route, in a column of its own.
        !onRoute && "xl:[--row-indent:0px]",
        className,
      )}
      data-slot="course-plan"
    >
      {onRoute ? (
        <RouteTitle down id={titleId}>
          {title}
        </RouteTitle>
      ) : (
        <h2 className="text-section relative" id={titleId}>
          {/* The hero's mark, in the same stop, draws the line through this one, but a phone hides it. */}
          <RouteMark className="sm:hidden" down />
          <RouteMark className="max-sm:hidden xl:hidden" />
          {title}
        </h2>
      )}

      <div className={PLAN_BODY_CLASS}>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-muted-foreground flex flex-wrap items-baseline gap-x-2 text-lg font-medium tracking-[-0.01em]">
            {t.rich("{count, plural, one {<big>#</big> lesson} other {<big>#</big> lessons}}", {
              big: renderBig,
              count: lessonCount,
            })}
          </p>

          <p className="text-muted-foreground text-reading max-w-120 leading-relaxed">
            {t(
              "You study the next few, then a short practice on them. Your plan skips what you already know.",
            )}
          </p>
        </div>

        <FirstLessons chapter={firstChapter} />
      </div>
    </div>
  );
}
