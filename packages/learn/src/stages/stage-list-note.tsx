import { OpenPageHere } from "@zoonk/ui/components/open-page-here";
import { cn } from "@zoonk/ui/lib/utils";
import { MARK_CLASS, Step } from "./stage-list";
import { Line } from "./stage-marks";

/**
 * Decisions and news about the plan, on the line where the learner is, or after its end (a null
 * `look`). It takes no room while there's nothing to say, and the page opens at it either way.
 */
export function StageListNote({
  children,
  className,
  look,
  ...props
}: React.ComponentProps<"li"> & { look: React.ComponentProps<typeof Line>["look"] | null }) {
  return (
    <Step
      className={cn(
        // In the list's flow even when it's empty: the page opens at it.
        "not-has-[[data-slot=stage-note]>:not(:empty)]:h-0 not-has-[[data-slot=stage-note]>:not(:empty)]:overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex gap-4">
        <span className={MARK_CLASS}>{look && <Line look={look} />}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-4 py-3" data-slot="stage-note">
          {children}
        </div>
      </div>
      <OpenPageHere />
    </Step>
  );
}
