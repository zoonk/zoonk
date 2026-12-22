import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { type StepState } from "./step-state";

const CHIP_CLASS: Record<StepState, string> = {
  ahead: "bg-muted text-foreground",
  along: "bg-surface-3 text-muted-foreground",
  heard: "bg-success/15 text-success-text",
  helped: "border-muted-foreground/60 text-muted-foreground border-2 border-dashed",
  missed: "border-muted-foreground/60 text-muted-foreground border-2 border-dashed",
  now: "bg-selected-tint ring-foreground text-foreground forced-fill ring-2 ring-inset",
  rest: "",
};

/** One step of a strip, as wide as it lasts. */
export function StepChip({
  className,
  name,
  state,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & { name: string; state: StepState }) {
  return (
    <span
      className={cn(
        "flex items-center justify-center overflow-hidden rounded-xl font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none",
        CHIP_CLASS[state],
        className,
      )}
      data-state={state}
      {...props}
    >
      {state === "heard" ? <CheckIcon aria-hidden="true" className="size-5" /> : name}
    </span>
  );
}
