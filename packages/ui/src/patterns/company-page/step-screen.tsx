import { BottomBar, BottomBarActions, FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { PageTitle, PageTopRow } from "@zoonk/ui/components/page-top";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * One step on a company's page, outside the app's frame: the company or the way back at the top, one
 * title, and the step's actions in the bar.
 */
export function StepScreen({
  actions,
  children,
  end,
  line,
  mark,
  middle,
  note,
  title,
  wide = false,
  ...props
}: Omit<React.ComponentProps<"main">, "title"> & {
  actions?: React.ReactNode;
  /** Ends the top row, such as a way to log in. */
  end?: React.ReactNode;
  /** Under the title, for a step that needs one more fact. */
  line?: React.ReactNode;
  /** The company, linking to its page, or the way back to the step before. */
  mark?: React.ReactNode;
  /** How far through the steps this one is. */
  middle?: React.ReactNode;
  note?: React.ReactNode;
  title: React.ReactNode;
  /** Room for something beside the step on a computer. */
  wide?: boolean;
}) {
  return (
    <div
      className={cn("bg-background flex min-h-dvh flex-col px-(--page-gutter)", FRAME_GUTTER_CLASS)}
    >
      <header className="flex h-16 shrink-0 items-center">
        <PageTopRow actions={end} back={mark} className="w-full" middle={middle} />
      </header>

      <main
        className={cn(
          "mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 pt-4 pb-10 lg:pt-14",
          wide && "lg:max-w-5xl",
        )}
        {...props}
      >
        <div className="flex flex-col gap-3">
          <PageTitle variant="headline">{title}</PageTitle>
          {line && <p className="text-muted-foreground text-base text-pretty">{line}</p>}
        </div>
        {children}
      </main>

      {actions && (
        <BottomBar note={note}>
          <BottomBarActions>{actions}</BottomBarActions>
        </BottomBar>
      )}
    </div>
  );
}

/** What a step says about the person's own case, one named line at a time. */
export function FactList({ children }: { children: React.ReactNode }) {
  return (
    <dl className="flex flex-col divide-y" data-slot="fact-list">
      {children}
    </dl>
  );
}

export function Fact({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:gap-6">
      <dt className="text-muted-foreground w-32 shrink-0 text-sm leading-6">{label}</dt>
      <dd className="min-w-0 flex-1 text-base leading-6 font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}
