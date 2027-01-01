import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, FlagIcon } from "lucide-react";
import { Stage } from "./stage";
import { WeekAway } from "./week-away";

const DONE = 1;
const AHEAD = 2;

function RoadDot({ state }: { state: "ahead" | "done" | "here" }) {
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full",
        state === "done" && "bg-success text-background size-[1.9em]",
        state === "here" &&
          "bg-card text-success-text size-[3.3em] shadow-[inset_0_0_0_0.2em_var(--success),0_0_0_0.4em_color-mix(in_oklab,var(--success)_18%,transparent)]",
        state === "ahead" && "bg-card size-[1.9em] shadow-[inset_0_0_0_0.1em_var(--border)]",
      )}
    >
      {state === "done" && <CheckIcon className="size-[1.15em]" strokeWidth={3} />}
      {state === "here" && <span className="text-[1.2em] font-semibold">{DONE + 1}</span>}
    </span>
  );
}

/** The learner's place on the road, where they left it. */
export function RoadCard({
  buddy,
}: {
  /** Who stands on the learner's place, sized by it. */
  buddy: React.ReactNode;
}) {
  return (
    <div className="relative mx-[1.5em] my-[2.4em] flex items-center justify-between pt-[7em]">
      <span className="bg-border absolute inset-x-0 bottom-[1.6em] h-[0.14em]" />
      {Array.from({ length: DONE }, (_, place) => (
        <RoadDot key={`done-${String(place)}`} state="done" />
      ))}
      <span className="relative">
        <RoadDot state="here" />
        <span className="absolute bottom-full left-1/2 mb-[0.1em] w-[8em] -translate-x-1/2">
          {buddy}
        </span>
      </span>
      {Array.from({ length: AHEAD }, (_, place) => (
        <RoadDot key={`ahead-${String(place)}`} state="ahead" />
      ))}
      <span className="bg-card relative ps-[0.3em]">
        <FlagIcon className="size-[1.5em]" />
      </span>
    </div>
  );
}

/** The learner's buddy as the story draws it, each filling the width it's given. */
export type DrawnBuddy = { asleep: React.ReactNode; awake: React.ReactNode };

/** A plan left for a week: nothing piled up, and the learner's place is where it was. */
export function PlacePicture({ buddy, turned }: { buddy: DrawnBuddy; turned: boolean }) {
  return (
    <Stage becomes card={turned && <RoadCard buddy={buddy.awake} />}>
      <WeekAway buddy={buddy.asleep} />
    </Stage>
  );
}
