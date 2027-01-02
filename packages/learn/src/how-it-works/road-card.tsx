import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, FlagIcon } from "lucide-react";

const DONE = 1;
const AHEAD = 2;

const HERE_RINGS =
  "inset 0 0 0 0.2em var(--success), 0 0 0 0.4em color-mix(in oklab, var(--success) 18%, transparent)";

function RoadDot({ done = false }: { done?: boolean }) {
  return (
    <span
      className={cn(
        "relative grid size-8 shrink-0 place-items-center rounded-full",
        done ? "bg-success text-background" : "bg-card ring-border ring-2 ring-inset",
      )}
    >
      {done && <CheckIcon className="size-5" strokeWidth={3} />}
    </span>
  );
}

/** A plan's road with the learner's place on it, and their buddy standing there. */
export function RoadCard({ buddy }: { buddy: React.ReactNode }) {
  return (
    <div
      className="relative flex items-center justify-between"
      style={{ margin: "2.4em 1.5em", paddingTop: "7em" }}
    >
      <span
        className="bg-border absolute inset-x-0"
        style={{ bottom: "1.68em", height: "0.14em" }}
      />
      {Array.from({ length: DONE }, (_, place) => (
        <RoadDot done key={`done-${String(place)}`} />
      ))}
      <span
        className="bg-card text-success-text relative grid size-14 shrink-0 place-items-center rounded-full"
        style={{ boxShadow: HERE_RINGS }}
      >
        <span className="font-semibold" style={{ fontSize: "1.2em" }}>
          {DONE + 1}
        </span>
        <span
          className="absolute bottom-full"
          style={{ left: "50%", translate: "-50% 0", width: "8em" }}
        >
          {buddy}
        </span>
      </span>
      {Array.from({ length: AHEAD }, (_, place) => (
        <RoadDot key={`ahead-${String(place)}`} />
      ))}
      <span className="bg-card relative ps-1">
        <FlagIcon className="size-6" />
      </span>
    </div>
  );
}
