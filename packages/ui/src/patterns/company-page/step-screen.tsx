import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { PageTopRow } from "@zoonk/ui/components/page-top";
import { StepFrame } from "@zoonk/ui/components/step-frame";

/**
 * One step on a company's page, outside the app's frame: the company or the way back at the top, one
 * title, and the step's actions in the bar.
 */
export function StepScreen({
  actions,
  end,
  mark,
  middle,
  note,
  ...props
}: Omit<React.ComponentProps<typeof StepFrame>, "bar" | "top"> & {
  actions?: React.ReactNode;
  /** Ends the top row, such as a way to log in. */
  end?: React.ReactNode;
  /** The company, linking to its page, or the way back to the step before. */
  mark?: React.ReactNode;
  /** How far through the steps this one is. */
  middle?: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <StepFrame
      bar={
        actions && (
          <BottomBar note={note}>
            <BottomBarActions>{actions}</BottomBarActions>
          </BottomBar>
        )
      }
      top={<PageTopRow actions={end} back={mark} className="w-full" middle={middle} />}
      {...props}
    />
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
