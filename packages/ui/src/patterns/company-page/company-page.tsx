import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, type ReactNode } from "react";

/*
 * The parts of a company's page, each in its one place. The finished page and its first HTML both
 * stand on them, so what arrives lands where it was awaited.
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

function CourseRoom({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-4 lg:flex-col lg:items-stretch lg:gap-3", className)}>
      <Skeleton className="size-24 rounded-xl lg:aspect-3/2 lg:h-auto lg:w-full" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 lg:flex-none">
        <Skeleton className="h-4 w-4/5 rounded-sm" />
        <Skeleton className="h-3.5 w-3/5 rounded-sm" />
      </div>
    </div>
  );
}

/** A company's academy before anything about it is known: its mark and name, then its courses. */
export function CompanyPageRoom({ bar }: { bar?: ReactNode }) {
  return (
    <CompanyPage>
      {bar}
      <CompanyPageHeader aria-hidden="true" />
      <div
        aria-hidden="true"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-(--page-gutter) pb-10 lg:gap-10 lg:px-8"
      >
        <div className="flex flex-col items-center gap-3 lg:gap-4">
          <Skeleton className="size-12 rounded-[22%] lg:size-14" />
          <div className="flex w-full flex-col items-center gap-1.5 lg:gap-2">
            <div className="text-headline flex h-lh w-full items-center justify-center">
              <Skeleton className="h-[0.8em] w-72 max-w-4/5 rounded-lg" />
            </div>
            <div className="flex h-lh items-center text-lg lg:text-xl">
              <Skeleton className="h-4 w-64 rounded-sm lg:w-96" />
            </div>
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-3 lg:gap-y-10">
          <Skeleton className="aspect-3/2 w-full rounded-xl lg:col-span-2 lg:row-span-2 lg:aspect-auto" />
          <CourseRoom />
          <CourseRoom />
        </div>
      </div>
    </CompanyPage>
  );
}
