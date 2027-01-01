import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { ANSWER_MARK_CLASS, type AnswerOptionResult } from "./answer-tone";

export const RESULT_MARK: Record<AnswerOptionResult, React.ReactNode> = {
  guess: <MinusIcon />,
  right: <CheckIcon />,
  wrong: <XIcon />,
};

/**
 * An empty choice mark's line. Its shape alone says whether one answer counts or several, so it
 * reaches 3:1 at rest, as on iOS and Android, where a field's line stays soft.
 */
export const CHOICE_MARK_LINE_CLASS = "border-foreground/50 contrast-more:border-foreground";

export type PickMarkKind = "check" | "radio";

const PICKED_CLASS = "in-data-held:visible in-data-[held=unchecked]:invisible!";

/**
 * Says before any tap whether the question takes one answer (a radio) or several (a checkbox), and
 * which rows are picked, also after the verdict, as the kit's `RadioGroupItem` and `Checkbox` draw
 * them. The row is the control, so the mark is only drawn. Its room is there from the start.
 *
 * `verdict` is a checked row's mark for a touch screen, which draws no key for it to replace: there
 * it takes this mark's place, so a check is marked on the answer on a phone too.
 */
export function PickMark({
  kind,
  layout,
  picked,
  verdict,
}: {
  kind: PickMarkKind;
  layout: "row" | "stacked";
  picked: boolean;
  verdict?: React.ReactNode;
}) {
  return (
    <LineMarker
      aria-hidden="true"
      className={cn(
        layout === "stacked" &&
          "bg-background absolute inset-e-3 top-3 z-10 size-6 justify-center rounded-full",
      )}
      data-slot="answer-option-mark"
    >
      {verdict && (
        <span className={cn(ANSWER_MARK_CLASS, "size-4 pointer-fine:hidden")}>{verdict}</span>
      )}

      <span
        className={cn(
          "text-selected-foreground size-4 items-center justify-center border bg-[light-dark(transparent,color-mix(in_oklab,var(--input)_30%,transparent))]",
          verdict ? "hidden pointer-fine:flex" : "flex",
          CHOICE_MARK_LINE_CLASS,
          kind === "radio" ? "rounded-full" : "rounded-xs",
          "in-data-held:border-selected in-data-held:bg-selected in-data-[held=unchecked]:border-foreground/50! in-data-[held=unchecked]:bg-transparent!",
          picked && "border-selected bg-selected",
        )}
      >
        {kind === "radio" ? (
          <span
            className={cn("size-2 rounded-full bg-current", PICKED_CLASS, !picked && "invisible")}
          />
        ) : (
          <CheckIcon
            className={cn(
              "size-3.5 forced-colors:text-[HighlightText]",
              PICKED_CLASS,
              !picked && "invisible",
            )}
          />
        )}
      </span>
    </LineMarker>
  );
}

/** A row the learner picks on draws the mark its role says; one that acts at once or only shows an answer has none. */
export function getPickMark({
  hasAction,
  picks,
  role,
}: {
  hasAction: boolean;
  picks: boolean;
  role: React.AriaRole | undefined;
}): PickMarkKind | null {
  if (!picks || !hasAction) {
    return null;
  }

  if (role === "checkbox") {
    return "check";
  }

  return role === undefined || role === "radio" ? "radio" : null;
}
