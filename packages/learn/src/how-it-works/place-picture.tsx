import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PaperDesk, Scribble } from "./paper-desk";

const LATE = [56, 68, 47, 62, 52, 72, 44] as const;
const WEEK = LATE.length;
const DONE = 1;
const AHEAD = 2;

/** A timetable's week nobody studied: every day still has its box to tick. */
function BacklogPaper() {
  const t = useExtracted();

  return (
    <div>
      <p className="w-fit -rotate-2 border-b-[0.16em] border-(--school-pen) pb-[0.1em] text-[1.5em] leading-[1.2em] font-bold text-(--school-pen)">
        {t({
          description:
            "Written in red pen over a drawn timetable of a week nobody studied: how many lessons are late. As short as it can be.",
          message: "{count, plural, one {# lesson behind} other {# lessons behind}}",
          values: { count: WEEK },
        })}
      </p>
      <div className="mt-[0.95em]">
        {LATE.map((width) => (
          <span className="flex h-[1.75em] items-center gap-[0.8em]" key={width}>
            <span className="size-[1em] shrink-0 rounded-[0.2em] border-[0.13em] border-current" />
            <Scribble width={width} />
          </span>
        ))}
      </div>
    </div>
  );
}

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

/** A plan left for a week: nothing piled up, and the learner's place is where it was. */
export function PlacePicture({
  buddy,
  className,
  turned = true,
}: {
  /** Who stands on the learner's place, sized by it. */
  buddy?: React.ReactNode;
  className?: string;
  turned?: boolean;
}) {
  return (
    <PaperDesk
      card={
        turned && (
          <div className="relative mx-[1.5em] flex items-center justify-between pt-[5.2em]">
            <span className="bg-border absolute inset-x-0 bottom-[1.6em] h-[0.14em]" />
            {Array.from({ length: DONE }, (_, place) => (
              <RoadDot key={`done-${String(place)}`} state="done" />
            ))}
            <span className="relative">
              <RoadDot state="here" />
              <span className="absolute bottom-full left-1/2 mb-[0.1em] w-[5.6em] -translate-x-1/2">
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
        )
      }
      className={className}
    >
      <BacklogPaper />
    </PaperDesk>
  );
}
