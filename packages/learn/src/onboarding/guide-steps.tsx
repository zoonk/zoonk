import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, type LucideIcon, MinusIcon } from "lucide-react";
import { ProgressRing } from "../_components/progress-ring";

/**
 * `done`; `current`, the one to do now, drawn large; `later`, put off by the learner; `todo`, after
 * the current one.
 */
type GuideStepState = "current" | "done" | "later" | "todo";

export type GuideStepRow = {
  /** A line under the title, for a step still ahead: what it is, or how long it takes. */
  detail?: React.ReactNode;
  icon: LucideIcon;
  key: string;
  /** Its wait is past the usual time: the ring turns, since one almost full says almost done. */
  moving?: boolean;
  /** For a current step being written: how much of its wait went by, between 0 and 1. */
  share?: number;
  state: GuideStepState;
  title: React.ReactNode;
};

const CURRENT_TONE =
  "bg-success/10 text-success-text ring-success ring-2 ring-inset shadow-[0_0_0_6px_color-mix(in_oklab,var(--success)_15%,transparent)]";

function StepMark({
  icon: Icon,
  moving,
  share,
  state,
}: Pick<GuideStepRow, "icon" | "moving" | "share" | "state">) {
  if (state === "done") {
    return (
      <span className="bg-success text-background flex size-7 items-center justify-center rounded-full">
        <CheckIcon className="size-4" strokeWidth={2.5} />
      </span>
    );
  }

  if (state === "later") {
    return (
      <span className="border-muted-foreground/60 text-muted-foreground flex size-7 items-center justify-center rounded-full border-[1.5px] border-dashed">
        <MinusIcon className="size-3.5" />
      </span>
    );
  }

  if (state === "current" && share !== undefined) {
    return (
      <ProgressRing className="bg-background size-11" moving={moving} share={share}>
        <Icon className="text-success-text size-5" />
      </ProgressRing>
    );
  }

  if (state === "current") {
    return (
      <span className={cn("flex size-11 items-center justify-center rounded-full", CURRENT_TONE)}>
        <Icon className="size-6" />
      </span>
    );
  }

  return (
    <span className="bg-background ring-border text-muted-foreground flex size-8 items-center justify-center rounded-full ring-1 ring-inset">
      <Icon className="size-4" />
    </span>
  );
}

function GuideStep({ detail, icon, moving, share, state, title }: GuideStepRow) {
  const passed = state === "done" || state === "later";

  return (
    <li
      aria-current={state === "current" ? "step" : undefined}
      className="relative grid min-h-14 grid-cols-[2.75rem_1fr] items-center gap-x-3"
      data-slot="guide-step"
      data-state={state}
    >
      <span aria-hidden="true" className="bg-background relative flex justify-center">
        <StepMark icon={icon} moving={moving} share={share} state={state} />
      </span>

      <span className="flex min-w-0 flex-col gap-0.5 py-1">
        <span
          className={cn(
            "wrap-break-word",
            passed && "text-muted-foreground text-base",
            state === "current" && "text-xl leading-tight font-semibold",
            state === "todo" && "text-base font-medium",
          )}
        >
          {title}
        </span>
        {detail && !passed && <span className="text-muted-foreground text-base">{detail}</span>}
      </span>
    </li>
  );
}

/**
 * A goal's way to its plan as a short route: each step's mark, its name and one line, joined by a
 * thin line, the current one large. The overview, the waits and lesson 1's end draw the same steps.
 * The marks sit in `BuddySays`'s face column and the names start where its sentence does.
 */
export function GuideSteps({ steps }: { steps: readonly GuideStepRow[] }) {
  return (
    <ol
      className="before:bg-border relative flex flex-col gap-4 before:absolute before:inset-y-7 before:inset-s-5.5 before:w-px before:-translate-x-1/2"
      data-slot="guide-steps"
    >
      {steps.map(({ key, ...step }) => (
        <GuideStep key={key} {...step} />
      ))}
    </ol>
  );
}
