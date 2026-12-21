import { cn } from "@zoonk/ui/lib/utils";
import { Check, Keyboard, Plus, X } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ACTIVITY_BOX_CLASS,
  ACTIVITY_CONTROL_CLASS,
  ACTIVITY_EMPTY_CLASS,
  ACTIVITY_FIELD_CLASS,
  ACTIVITY_LINE_CLASS,
} from "../_components/activity-canvas";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";

const CELL =
  "flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-center gap-0.5 px-1 text-center font-medium wrap-anywhere";

export function Amount({
  unit,
  label,
  right,
  locked,
  text,
  change,
}: {
  unit: string;
  label: string;
  right?: boolean;
  locked: boolean;
  text: string;
  change: (value: string) => void;
}) {
  const t = useExtracted();
  const mark = right !== undefined;
  const tone = right ? ACTIVITY_COLOR.right : ACTIVITY_COLOR.wrong;
  const Icon = right ? Check : X;

  return (
    <label
      className={cn(
        CELL,
        ACTIVITY_FIELD_CLASS,
        "flex-nowrap gap-1 px-1.5",
        mark && tone.box,
        mark && tone.soft,
      )}
    >
      <span className="text-muted-foreground">{unit}</span>
      <input
        aria-label={[unit, label, mark && (right ? t("Correct answer") : t("Incorrect"))]
          .filter(Boolean)
          .join(", ")}
        className="text-foreground min-w-0 flex-1 text-base tabular-nums outline-none"
        disabled={locked}
        inputMode="decimal"
        value={text}
        onChange={(event) => change(event.target.value)}
      />
      {mark ? (
        <Icon aria-hidden className={cn("size-4 shrink-0", tone.text)} />
      ) : (
        !text && <Keyboard aria-hidden className="text-muted-foreground size-4 shrink-0" />
      )}
    </label>
  );
}

export function Choice({
  current,
  label,
  locked,
  pick,
  right,
  shown,
}: {
  current: boolean;
  label: string;
  locked: boolean;
  pick: () => void;
  right?: boolean;
  shown?: string;
}) {
  const t = useExtracted();
  const mark = right !== undefined;
  const tone = right ? ACTIVITY_COLOR.right : ACTIVITY_COLOR.wrong;
  const Icon = right ? Check : X;

  return (
    <button
      type="button"
      aria-label={[label, shown, mark && (right ? t("Correct answer") : t("Incorrect"))]
        .filter(Boolean)
        .join(", ")}
      aria-pressed={current}
      disabled={locked}
      onClick={pick}
      className={cn(
        ACTIVITY_CONTROL_CLASS,
        ACTIVITY_BOX_CLASS,
        CELL,
        current && ACTIVITY_LINE_CLASS.active,
        !shown && !current && [ACTIVITY_EMPTY_CLASS, "border-muted-foreground/60"],
        mark && tone.box,
        mark && tone.soft,
      )}
    >
      {shown ?? (current && <Plus aria-hidden className="text-viz-accent size-4" />)}
      {shown && (
        <Icon aria-hidden className={cn("size-4 shrink-0", tone.text, !mark && "invisible")} />
      )}
    </button>
  );
}
