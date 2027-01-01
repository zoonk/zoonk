import {
  MEASURED_CLASS,
  Page,
  type PageMeasure,
  pageMeasureClass,
} from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";

/** Ends a bottom bar's buttons where the column of a company's own site ends. */
export const COMPANY_BAR_CLASS = "lg:mx-auto lg:max-w-[calc(--spacing(272)+2*var(--page-gutter))]";

/**
 * The room under a company's header, on its own site or, with `isInApp`, in the app's frame, which
 * has the gutter and the landmark already. It holds the gutter its bottom bar reaches back over.
 */
export function CompanyMain({
  bar,
  children,
  className,
  isInApp = false,
  measure,
}: {
  bar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  isInApp?: boolean;
  measure?: PageMeasure;
}) {
  if (isInApp) {
    return (
      <Page measure={measure}>
        <div className={cn("w-full", className)}>{children}</div>
        {bar}
      </Page>
    );
  }

  return (
    <main className="flex w-full flex-1 flex-col px-(--page-gutter) lg:[--page-gutter:--spacing(8)]">
      <div className="mx-auto w-full max-w-272 flex-1">
        <div
          className={cn(
            "w-full pb-10",
            measure && [pageMeasureClass(measure), MEASURED_CLASS],
            className,
          )}
        >
          {children}
        </div>
      </div>
      {bar}
    </main>
  );
}
