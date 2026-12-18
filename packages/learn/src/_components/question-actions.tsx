"use client";

import { Button } from "@zoonk/ui/components/button";
import { ShortcutTooltip } from "@zoonk/ui/components/shortcut-tooltip";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { EnterButton } from "./enter-button";
import { useHasPlacedMainAction } from "./main-action-slot";
import { useFocusOnRemovedControl } from "./suggestion-focus";
import { TASK_BACK_ACTION_CLASS, TaskActionLabel, TaskActions } from "./task-layout";

const QUESTION_MAIN_ACTION_ID = "question-main-action";

export type QuestionAction =
  | "check"
  | "confirm"
  | "continue"
  | "finish"
  | "keepThisOne"
  | "next"
  | "nextStep"
  | "saveRule"
  | "seeAnswer"
  | "seeResult"
  | "send"
  | "start"
  | "tryAgain";

function useActionLabel(action: QuestionAction): string {
  const t = useExtracted();

  const labels: Record<QuestionAction, string> = {
    check: t("Check"),
    confirm: t("Confirm"),
    continue: t("Continue"),
    finish: t({
      description: "[finish-button] Completes an activity, submits answers, or closes the summary.",
      message: "Finish",
    }),
    keepThisOne: t({
      description: "After changing one move and comparing, keeps the new run as the learner's.",
      message: "Keep this one",
    }),
    next: t({
      description: "[navigation-action] Advance to the next question, screen, map, or suggestion.",
      message: "Next",
    }),
    nextStep: t("Next step"),
    saveRule: t("Save rule"),
    seeAnswer: t("See answer"),
    seeResult: t("See result"),
    send: t({
      description: "Sends the learner's reply in a lesson's conversation to be checked.",
      message: "Send",
    }),
    start: t({
      description: "[start-button] Button that starts a learning activity.",
      message: "Start",
    }),
    tryAgain: t({
      description:
        "Button under a missed answer the learner gets to fix themselves: gives the answer back to change it.",
      message: "Try again",
    }),
  };

  return labels[action];
}

/** A question's bar moves focus to the main action when a control leaves. */
export function QuestionActions(props: React.ComponentProps<typeof TaskActions>) {
  const row = useRef<HTMLDivElement>(null);

  // A recording's Record and Stop are drawn into the row from the step, so the row reads them to
  // render again, and recover focus, when Stop leaves. The main action is whatever Enter presses.
  useHasPlacedMainAction();

  useFocusOnRemovedControl(
    row,
    () => row.current?.querySelector<HTMLElement>("[data-enter]") ?? null,
  );

  return <TaskActions data-slot="question-actions" ref={row} {...props} />;
}

/**
 * A task's way back one screen (←), at the start of its bar; `label` names what it goes back to.
 * Where there's no screen to go back to, it's disabled rather than left out, so the row never moves.
 */
export function QuestionBack({
  className,
  label,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children" | "size" | "variant"> & {
  label?: string;
}) {
  const t = useExtracted();
  const name = label ?? t("Previous screen");

  return (
    <ShortcutTooltip align="start" label={name} shortcut="previous" side="top">
      <Button
        aria-keyshortcuts={shortcutKeys("previous")}
        className={cn(TASK_BACK_ACTION_CLASS, className)}
        data-slot="question-back"
        focusableWhenDisabled
        size="icon"
        variant="outline"
        {...props}
      >
        <ChevronLeftIcon aria-hidden="true" />
        <span className="sr-only">{name}</span>
      </Button>
    </ShortcutTooltip>
  );
}

/** A step's quiet choice for the bar's `secondary` slot, above the main row on phones with an icon control. */
export function QuestionSecondAction({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      className={cn("max-lg:px-4", className)}
      data-slot="question-second-action"
      size="xl"
      variant="outline"
      {...props}
    />
  );
}

/** The quieter answer, with tighter padding where both answers share a phone's row. */
export function QuestionDontKnow({
  busy = false,
  children,
  disabled = false,
  onPress,
}: {
  busy?: boolean;
  children?: React.ReactNode;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useExtracted();

  return (
    <Button
      busy={busy}
      className="shrink-0 max-lg:px-3"
      data-slot="question-dont-know"
      disabled={disabled}
      focusableWhenDisabled
      onClick={onPress}
      size="xl"
      variant="outline"
    >
      {children || t("I don’t know yet")}
    </Button>
  );
}

/**
 * One button through a question, so keyboard focus stays on it from Check to Continue. Enter
 * pressed elsewhere moves focus to it, since an answer option locks while it's checked.
 *
 * `enter` is `EnterButton`'s: `host` when the screen binds Enter itself, `off` when Enter must not
 * press it (handing in).
 */
export function QuestionMainAction({
  action,
  busy = false,
  children,
  disabled = false,
  enter = "bound",
  id = QUESTION_MAIN_ACTION_ID,
  onPress,
  ...props
}: Omit<React.ComponentProps<typeof EnterButton>, "size"> & {
  action: QuestionAction;
  onPress?: () => void;
}) {
  const label = useActionLabel(action);

  return (
    <EnterButton
      busy={busy}
      data-slot="question-main-action"
      disabled={disabled}
      enter={enter}
      id={id}
      onClick={onPress}
      {...props}
    >
      <TaskActionLabel>{children ?? label}</TaskActionLabel>
    </EnterButton>
  );
}

/** Focus on the question's main action, which stays the same button from Check to Continue. */
export function focusQuestionMainAction() {
  document.querySelector<HTMLElement>(`#${QUESTION_MAIN_ACTION_ID}`)?.focus();
}

/**
 * On a control that keeps its own Enter (a checkbox, a step, a pair), completing the answer moves
 * focus to the main action, so Enter checks instead of undoing the last pick.
 */
export function useFocusMainActionWhenComplete({
  complete,
  containerRef,
}: {
  complete: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
}) {
  useEffect(() => {
    if (complete && containerRef.current?.contains(document.activeElement)) {
      focusQuestionMainAction();
    }
  }, [complete, containerRef]);
}
