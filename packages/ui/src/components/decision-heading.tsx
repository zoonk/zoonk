import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

const HEADING_CLASS = "flex flex-col gap-5 wrap-anywhere";
const WORDS_CLASS = "flex flex-col gap-2";

/**
 * What a page about one decision asks, under the mark of who it's about. `children` is what's said
 * about it, close under the title.
 */
export function DecisionHeading({
  children,
  mark,
  title,
}: {
  children?: React.ReactNode;
  mark?: React.ReactNode;
  title: string;
}) {
  return (
    <header className={HEADING_CLASS}>
      {mark}
      <div className={WORDS_CLASS}>
        <h1 className="text-title text-balance">{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** Holds the heading's room. `children` holds what's under the title, when it's always there. */
export function DecisionHeadingSkeleton({
  children,
  className,
  mark,
}: {
  children?: React.ReactNode;
  /** The title's width. */
  className?: string;
  mark: React.ReactNode;
}) {
  return (
    <div className={HEADING_CLASS}>
      {mark}
      <div className={WORDS_CLASS}>
        <Skeleton className={cn("text-title h-lh max-w-full rounded-lg", className)} />
        {children}
      </div>
    </div>
  );
}
