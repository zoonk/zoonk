import { TaskBody } from "@zoonk/learn/_components/task-layout";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { cn } from "@zoonk/ui/lib/utils";
import { BRAND_NAME } from "@zoonk/utils/brand";

/** What a child set to `display: contents` puts back on the column itself. */
export const COLUMN_CONTENT_CLASS = "mx-auto w-full max-w-(--column)";

/**
 * A page with only the top bar and a task's column: a sign-in gate, the CLI's login, an email's
 * link. `width="message"` is for a page that is a title and a button: from tablet width its column
 * is as narrow as the message, so it sits on the page's center line, not at the start of a wide
 * column. A bottom bar in it spans the screen: its buttons fill the column on a phone and a tablet,
 * and the main action sits at the bar's end on a computer.
 */
export function ColumnScreen({
  children,
  className,
  width = "column",
}: {
  children: React.ReactNode;
  className?: string;
  width?: "column" | "message";
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="sticky top-0 z-30 px-4 [--page-gutter:--spacing(4)]">
        <PageTopBar
          back={
            <BackLink aria-label={BRAND_NAME} render={<Link href="/" />}>
              {BRAND_NAME}
            </BackLink>
          }
        />
      </div>
      <main className="flex flex-1 flex-col">
        <TaskBody
          className={cn(
            "max-w-none py-12 [--column:var(--container-column)] [--page-bottom:--spacing(12)] [--page-gutter:--spacing(4)] sm:py-16 sm:[--page-bottom:--spacing(16)]",
            "[&>*:not([data-slot=bottom-bar],.contents)]:mx-auto [&>*:not([data-slot=bottom-bar],.contents)]:w-full [&>*:not([data-slot=bottom-bar],.contents)]:max-w-(--column)",
            "max-lg:**:data-[slot=bottom-bar-row]:mx-auto max-lg:**:data-[slot=bottom-bar-row]:max-w-[calc(var(--column)+2*var(--page-gutter))]",
            width === "message" && "sm:[--column:28rem]",
            className,
          )}
        >
          {children}
        </TaskBody>
      </main>
    </div>
  );
}
