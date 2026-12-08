"use client";

import { Button } from "@zoonk/ui/components/button";
import { ShortcutTooltip } from "@zoonk/ui/components/shortcut-tooltip";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useLayoutEffect, useRef } from "react";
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
  | "next"
  | "nextStep"
  | "seeAnswer"
  | "seeResult"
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
    next: t({
      description: "[navigation-action] Advance to the next question, screen, map, or suggestion.",
      message: "Next",
    }),
    nextStep: t("Next step"),
    seeAnswer: t("See answer"),
    seeResult: t("See result"),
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

/**
 * The row a question is answered from, for a frame's pinned bar (`TaskFrame`'s `footer`,
 * `TaskActionBar`, onboarding's `bar`): the way back with "I don't know yet"
 * (`BackWithSecondAction`), the main action, then the buddy (`ask`). Focus lost with a control that left moves to the main action.
 *
 * On a phone the main action is never the smaller answer: it joins "I don't know yet"'s line only
 * while it's at least as wide (`--question-dont-know`) with the buddy's ask (`question-ask`) still
 * beside it, which its end margin keeps room for; otherwise "I don't know yet" takes the line above.
 */
export function QuestionActions({ className, ...props }: React.ComponentProps<typeof TaskActions>) {
  const row = useRef<HTMLDivElement>(null);

  // A recording's Record and Stop are drawn into the row from the step, so the row reads them to
  // render again, and recover focus, when Stop leaves. The main action is whatever Enter presses.
  useHasPlacedMainAction();

  useFocusOnRemovedControl(
    row,
    () => row.current?.querySelector<HTMLElement>("[data-enter]") ?? null,
  );

  return (
    <TaskActions
      // On a phone a row that also holds the way back has no room for it, so it takes the line above.
      className={cn(
        "has-data-[slot=question-back]:*:data-[slot=question-dont-know]:max-lg:basis-full",
        "max-lg:*:data-enter:min-w-[min(var(--question-dont-know),100%-3.25rem)]",
        "max-lg:*:data-enter:has-[+[data-slot=bottom-bar-ask]>[data-slot=question-ask]]:me-13 max-lg:*:data-enter:has-[+[data-slot=bottom-bar-ask]>[data-slot=question-ask]]:max-w-[calc(100%-3.25rem)] max-lg:[&>[data-slot=bottom-bar-ask]>[data-slot=question-ask]]:-ms-13",
        className,
      )}
      data-slot="question-actions"
      ref={row}
      {...props}
    />
  );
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

/**
 * A bar's way back with its second action, each where it's drawn so it's read in that order: from
 * `lg` the way back starts the row; on a phone the second action takes the line above and the way
 * back starts the row under it. The way back is placed at both spots and hidden at the size that
 * doesn't draw it there, so only one is ever reachable.
 */
export function BackWithSecondAction({
  back,
  children,
}: {
  back: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="contents max-lg:hidden">{back}</div>
      {children}
      <div className="contents lg:hidden">{back}</div>
    </>
  );
}

/**
 * A step's quiet second choice, in the bar before the main action: an outline button with a word or
 * two ("Review", "View"), so nothing a step offers sits as a text link under the bar. Where the screen
 * is too narrow for its words on one line, they wrap.
 */
export function QuestionSecondAction({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      className={cn(
        "max-w-full shrink-0 max-lg:px-4",
        "[@media(width<20em)]:h-auto [@media(width<20em)]:min-h-11 [@media(width<20em)]:shrink [@media(width<20em)]:py-2 [@media(width<20em)]:whitespace-normal",
        className,
      )}
      data-slot="question-second-action"
      size="xl"
      variant="outline"
      {...props}
    />
  );
}

/** "I don't know yet"'s one-line width, whatever line it's on, on its row while it's shown (`QuestionActions`). */
function useDontKnowWidthOnRow(button: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = button.current;
    const row = element?.closest<HTMLElement>("[data-slot=question-actions]");
    const label = element?.querySelector("[data-slot=busy-content]");

    if (!element || !row || !label) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(element);

      const sides = [
        style.paddingInlineStart,
        style.paddingInlineEnd,
        style.borderInlineStartWidth,
        style.borderInlineEndWidth,
      ].reduce((sum, side) => sum + Number(side.replace("px", "")), 0);

      row.style.setProperty(
        "--question-dont-know",
        `${label.getBoundingClientRect().width + sides}px`,
      );
    });

    observer.observe(element);
    observer.observe(label);

    return () => {
      observer.disconnect();
      row.style.removeProperty("--question-dont-know");
    };
  }, [button]);
}

/**
 * The quieter of the two answers: words alone, with a phone's tighter padding, so the main action
 * beside it keeps the larger part of the row. `children` replaces the words where the question has
 * its own, such as a listening question's.
 */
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
  const button = useRef<HTMLButtonElement>(null);

  useDontKnowWidthOnRow(button);

  return (
    <Button
      busy={busy}
      className="shrink-0 max-lg:px-3"
      data-slot="question-dont-know"
      disabled={disabled}
      focusableWhenDisabled
      onClick={onPress}
      ref={button}
      size="xl"
      variant="outline"
    >
      {children || t("I don't know yet")}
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
