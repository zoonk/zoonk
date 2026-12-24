import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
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

export function CompanyPageHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "flex h-16 shrink-0 items-center justify-between gap-4 px-(--page-gutter) lg:px-8",
        className,
      )}
      {...props}
    />
  );
}

export function CompanyPageMain({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-(--page-gutter) pb-10 lg:gap-16 lg:px-8",
        className,
      )}
      {...props}
    />
  );
}

/** The size of the company's mark over its academy's name. */
export const COMPANY_PAGE_MARK_CLASS = "size-12 lg:size-14";

/** The company's mark over the academy's name, with what the company offers under it. */
export function CompanyPageOpening({ children, mark }: { children: ReactNode; mark: ReactNode }) {
  return (
    <div
      className="flex flex-col items-center gap-3 text-center lg:-mb-6 lg:gap-4"
      data-slot="poster-words"
    >
      {mark}
      <div className="flex flex-col gap-1.5 lg:gap-2">{children}</div>
    </div>
  );
}

export function CompanyPageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-headline wrap-anywhere">{children}</h1>;
}

/** A group's courses, the first one large. */
export const COURSE_GRID_CLASS = "grid gap-6 lg:grid-cols-3 lg:gap-y-10";
export const LEAD_COURSE_CLASS = "lg:col-span-2 lg:row-span-2";

const SMALL_COURSES = ["one", "two", "three", "four", "five"];

function SmallCourseRoom() {
  return (
    <div className="flex items-center gap-4 lg:flex-col lg:items-stretch lg:gap-3">
      <Skeleton className="size-24 shrink-0 rounded-xl lg:aspect-3/2 lg:h-auto lg:w-full" />
      <div className="flex w-full flex-col gap-2.5">
        <Skeleton className="h-4 w-4/5 rounded-sm" />
        <Skeleton className="h-3.5 w-3/5 rounded-sm" />
      </div>
    </div>
  );
}

/** The room of the first courses, with what's being made in the place of the one that leads. */
export function CompanyPageCoursesRoom({ children }: { children?: ReactNode }) {
  return (
    <div className={COURSE_GRID_CLASS}>
      <div className={cn("flex flex-col gap-4 lg:flex-col-reverse lg:gap-5", LEAD_COURSE_CLASS)}>
        <div className="bg-muted flex aspect-3/2 flex-col items-center justify-center rounded-xl p-5 lg:grow">
          {children && (
            <ol aria-live="polite" className="flex max-w-full flex-col gap-4 text-base">
              {children}
            </ol>
          )}
        </div>
        <Skeleton className="h-7 w-3/5 rounded-md" />
      </div>
      {SMALL_COURSES.map((course) => (
        <div aria-hidden="true" key={course}>
          <SmallCourseRoom />
        </div>
      ))}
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

/** The page while it's being made: what it's made of shows where its first course will be. */
export function CompanyPageInProgress({
  bar,
  children,
  mark,
  notice,
  title,
  ...props
}: Omit<ComponentProps<typeof CompanyPage>, "title"> & {
  /** Who can see the page. Its owner reads it with no bar. */
  bar?: ReactNode;
  mark: ReactNode;
  /** What stopped it, when something did. */
  notice?: ReactNode;
  title: ReactNode;
}) {
  return (
    <CompanyPage {...props}>
      {bar && <PrivatePageBar>{bar}</PrivatePageBar>}
      <CompanyPageHeader aria-hidden="true" />
      <CompanyPageMain>
        <CompanyPageOpening mark={mark}>
          <CompanyPageTitle>{title}</CompanyPageTitle>
        </CompanyPageOpening>
        {notice}
        <CompanyPageCoursesRoom>{children}</CompanyPageCoursesRoom>
      </CompanyPageMain>
    </CompanyPage>
  );
}

/** A company's page before anything about it is known. */
export function CompanyPageRoom({ bar }: { bar?: ReactNode }) {
  return (
    <CompanyPage>
      {bar}
      <CompanyPageHeader aria-hidden="true" />
      <CompanyPageMain aria-hidden="true">
        <CompanyPageOpening
          mark={<Skeleton className={cn("rounded-[22%]", COMPANY_PAGE_MARK_CLASS)} />}
        >
          <Skeleton className="text-headline h-lh w-72 max-w-full rounded-lg" />
        </CompanyPageOpening>
        <CompanyPageCoursesRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}
