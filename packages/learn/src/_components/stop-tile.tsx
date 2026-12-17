import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleAlertIcon } from "lucide-react";
import { KindIcon, type LearnKind, kindTintClass } from "./kind-tile";

const MARK_CLASS = "size-10 [@media(height<36em)]:size-7";

function TileMark({ failed, kind }: { failed: boolean; kind: LearnKind }) {
  if (failed) {
    return <CircleAlertIcon aria-hidden="true" className={MARK_CLASS} />;
  }

  return kind === "challenge" ? (
    <TricksterFace className="size-16 [@media(height<36em)]:size-11" />
  ) : (
    <KindIcon className={MARK_CLASS} kind={kind} />
  );
}

/** The Trickster brings his own colors, so he stands on plain ground. */
function getTone({ failed, kind }: { failed: boolean; kind: LearnKind }): string {
  if (failed) {
    return "bg-warning/12 text-warning-text";
  }

  return kind === "challenge" ? "bg-muted" : kindTintClass(kind);
}

/**
 * One activity as a screen's object: its kind's mark, large on its hue. It stays as it is while the
 * activity is written, and turns to a warning when that failed. `label` names the kind where the
 * screen's title doesn't.
 */
export function StopTile({
  className,
  failed = false,
  kind,
  label,
}: {
  className?: string;
  failed?: boolean;
  kind: LearnKind;
  label?: string;
}) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(
        "flex size-24 items-center justify-center rounded-2xl [@media(height<36em)]:size-16",
        getTone({ failed, kind }),
        className,
      )}
      data-slot="stop-tile"
      data-state={failed ? "failed" : "ready"}
      role={label ? "img" : undefined}
    >
      <TileMark failed={failed} kind={kind} />
    </span>
  );
}
