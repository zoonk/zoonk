import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, type ReactNode } from "react";

/*
 * The parts of a company's page, each in its one place. The finished page, the page while it's
 * being made and its first HTML all stand on them, so what arrives lands where it was awaited.
 */

export function CompanyPage({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "bg-background text-foreground flex min-h-dvh flex-col",
        FRAME_GUTTER_CLASS,
        className,
      )}
      {...props}
    />
  );
}

/** Over a page nobody has claimed yet: who can see it, then how it becomes theirs. */
export function PrivatePageBar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "bg-foreground text-background flex min-h-14 items-center justify-between gap-4 px-(--page-gutter) py-2 text-sm font-medium lg:px-8",
        className,
      )}
      {...props}
    />
  );
}

/** The bar, the page and its foot share one pair of edges, however wide the screen is. */
const EDGES_CLASS = "mx-auto w-full max-w-6xl px-(--page-gutter) lg:px-8";

export function CompanyPageHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(EDGES_CLASS, "flex h-16 shrink-0 items-center gap-6", className)}
      {...props}
    />
  );
}

export function CompanyPageMain({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(EDGES_CLASS, "flex flex-1 flex-col pt-5 pb-16 lg:pt-8", className)}
      {...props}
    />
  );
}

export function CompanyPageFoot({ className, ...props }: ComponentProps<"footer">) {
  return (
    <footer
      className={cn(
        EDGES_CLASS,
        "text-muted-foreground text-compact flex flex-wrap items-center gap-x-6 gap-y-3 pb-8",
        className,
      )}
      {...props}
    />
  );
}

/** A page's title, and what ends its row on a computer and follows it on a phone. */
export function CompanyPageTitle({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pb-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:pb-7">
      <h1 className="max-w-3xl min-w-0 text-xl leading-7 font-semibold tracking-tight text-balance wrap-anywhere lg:text-2xl lg:leading-8">
        {children}
      </h1>
      {end}
    </div>
  );
}

/** Courses listed together, all one size: four to a line on a computer, a list on a phone. */
export const COURSE_GRID_CLASS =
  "grid gap-5 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3 xl:grid-cols-4";

export const COURSE_CARD_CLASS = "items-center gap-4 sm:flex-col sm:items-stretch sm:gap-3";

export const COURSE_PICTURE_CLASS =
  "h-18 w-26 rounded-lg sm:aspect-3/2 sm:h-auto sm:w-full sm:rounded-xl";

const FIRST_COURSES = ["one", "two", "three", "four", "five", "six", "seven", "eight"];

/** The room of the first courses, under what's being made while they're awaited. */
export function CompanyPageCoursesRoom({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      {children ? (
        <ol aria-live="polite" className="flex max-w-full flex-col gap-4 text-base">
          {children}
        </ol>
      ) : (
        <Skeleton className="h-control w-full rounded-lg lg:w-92" />
      )}
      <div aria-hidden="true" className={COURSE_GRID_CLASS}>
        {FIRST_COURSES.map((course) => (
          <div className={cn("flex", COURSE_CARD_CLASS)} key={course}>
            <Skeleton className={cn("shrink-0", COURSE_PICTURE_CLASS)} />
            <div className="flex w-full flex-col gap-2">
              <Skeleton className="h-4 w-4/5 rounded-sm" />
              <Skeleton className="h-3.5 w-2/5 rounded-sm" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One thing the page gets, with where it stands: `mark` once it's there, a spinner while it's made. */
export function CompanyPageStep({
  children,
  current = false,
  mark,
}: {
  children: ReactNode;
  current?: boolean;
  mark?: ReactNode;
}) {
  const waiting = current ? (
    <Spinner aria-hidden="true" className="size-5" />
  ) : (
    <span aria-hidden="true" className="bg-foreground/20 size-2 rounded-full" />
  );

  return (
    <li aria-current={current ? "step" : undefined} className="flex min-w-0 items-center gap-3">
      <span className="flex size-5 shrink-0 items-center justify-center">{mark ?? waiting}</span>
      <span className={cn("truncate", !current && "text-muted-foreground")}>{children}</span>
    </li>
  );
}

/** A company's page before anything about it is known. */
export function CompanyPageRoom({ bar }: { bar?: ReactNode }) {
  return (
    <CompanyPage>
      {bar}
      <CompanyPageHeader aria-hidden="true">
        <Skeleton className="size-7 rounded-[22%]" />
      </CompanyPageHeader>
      <CompanyPageMain aria-hidden="true">
        <Skeleton className="mb-6 h-7 w-96 max-w-full rounded-md lg:mb-7 lg:h-8" />
        <CompanyPageCoursesRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}
