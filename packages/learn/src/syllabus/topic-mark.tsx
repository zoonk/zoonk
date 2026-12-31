import { cn } from "@zoonk/ui/lib/utils";
import { CircleMinusIcon } from "lucide-react";
import { ProgressRing } from "../_components/progress-ring";
import { StatusMark } from "../_components/status-mark";

const MIN_RING_SHARE = 0.15;

export type TopicMarkState =
  | { kind: "known" | "notPlanned" | "studied" | "toStudy" }
  | { kind: "inProgress"; share: number };

/** `holdsRoom` keeps a topic with no mark in line with the ones that have one. */
export function TopicMark({
  holdsRoom,
  mark,
  small = false,
}: {
  holdsRoom: boolean;
  mark: TopicMarkState | null;
  small?: boolean;
}) {
  if (!mark) {
    return holdsRoom && <span aria-hidden="true" className="size-4 shrink-0" />;
  }

  if (mark.kind === "studied" || mark.kind === "known" || mark.kind === "toStudy") {
    return (
      <StatusMark
        className={cn(small && "[&_svg]:size-3.5")}
        status={mark.kind === "toStudy" ? "todo" : "done"}
      />
    );
  }

  return (
    <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
      {mark.kind === "inProgress" ? (
        <ProgressRing
          className={small ? "size-3" : "size-3.5"}
          share={Math.max(MIN_RING_SHARE, mark.share)}
        />
      ) : (
        <CircleMinusIcon
          className={cn("text-muted-foreground/70", small ? "size-3.5" : "size-4")}
        />
      )}
    </span>
  );
}
