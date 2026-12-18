"use client";

import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useShortcut } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { createContext, use, useEffect, useRef, useState } from "react";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { TaskFrame, type TaskFrameAside } from "../shell/task-frame";
import { STEP_TITLE_SLOT } from "./step-card";
import { StepDots } from "./step-dots";
import { StepsBar } from "./steps-bar";
import { useTaskAsideShown } from "./task-header";
import { TASK_TITLE_CLASS } from "./task-layout";
import { type KeptStepsPlace, useStepsPlace } from "./use-steps-place";

export type StepsItem = {
  action?: React.ReactNode;
  /** The last step's own actions, in place of `finalAction` while it asks something. */
  finalAction?: React.ReactNode;
  finalSecondAction?: React.ReactNode;
  beside?: boolean;
  content: React.ReactNode;
  id: string;
  /**
   * Steps of its own, which its main action opens in its place with their own dots; the way on
   * stays beside that action, quiet, and the last of them goes on as this step's Continue would.
   */
  inner?: { label: string; steps: StepsItem[] };
  menu?: React.ReactNode;
  /** What the way on is called when it isn't the last step: the next step's name, if it has one. */
  nextLabel?: string;
  skippable?: boolean;
  option?: React.ReactNode;
};

const StepsShownContext = createContext(1);

// oxlint-disable-next-line no-empty-function -- Outside any steps there's nowhere to go.
const StepsGoToContext = createContext<(id: string) => void>(() => {});

/**
 * Moves to a step by its id, from anywhere in the steps: one of the current step's own first, so
 * a menu can jump to the end of the steps it sits over.
 */
export function useStepsGoTo(): (id: string) => void {
  return use(StepsGoToContext);
}

/** How many screens the steps around this are, at this width. */
export function useStepsShown(): number {
  return use(StepsShownContext);
}

function findStepTitle(container: HTMLElement | null) {
  return container?.querySelector<HTMLElement>(`[data-slot="${STEP_TITLE_SLOT}"]`) ?? null;
}

export function focusStepTitle(container: HTMLElement | null) {
  findStepTitle(container)?.focus({ preventScroll: true });
}

/**
 * Focuses a step's title, or the one a step still loading draws once it's there, unless the learner
 * has moved focus by then. Returns what stops the wait.
 */
function focusStepTitleWhenDrawn(container: HTMLElement | null) {
  if (!container || findStepTitle(container)) {
    focusStepTitle(container);
    return;
  }

  const focused = document.activeElement;

  const observer = new MutationObserver(() => {
    const title = findStepTitle(container);

    if (!title) {
      return;
    }

    observer.disconnect();

    if (document.activeElement === focused || document.activeElement === document.body) {
      title.focus({ preventScroll: true });
    }
  });

  observer.observe(container, { childList: true, subtree: true });
  return () => observer.disconnect();
}

type StepPosition = { position: number; total: number };

/**
 * The server can't know the width, so each arrangement's dots are drawn and CSS shows one
 * (`with-aside:hidden`, `without-aside:hidden`).
 */
function StepsTitle({
  after,
  phone,
  split,
  title,
  wide,
}: {
  after: number;
  phone: StepPosition;
  split: boolean;
  title: string | undefined;
  wide: StepPosition;
}) {
  const phoneTotal = phone.total + after;
  const wideTotal = wide.total + after;

  if (!title && phoneTotal <= 1) {
    return null;
  }

  return (
    <span className="flex min-w-0 flex-col items-center gap-1.5">
      {title && (
        <span className={TASK_TITLE_CLASS} data-slot="task-title">
          {title}
        </span>
      )}
      {phoneTotal > 1 && (
        <StepDots
          className={cn(split && "with-aside:hidden")}
          current={phone.position}
          total={phoneTotal}
        />
      )}
      {split && wideTotal > 1 && (
        <StepDots className="without-aside:hidden" current={wide.position} total={wideTotal} />
      )}
    </span>
  );
}

export function Steps({
  after = 0,
  aside,
  ask,
  exitHref,
  finalAction,
  finalSecondAction,
  headerEnd,
  hideBack = false,
  items,
  kept,
  note,
  renderQuietFinal,
  startAtEnd = false,
  title,
}: {
  /** Screens that follow the steps in the same flow (what a result earned), counted in the dots. */
  after?: number;
  aside?: TaskFrameAside | null;
  ask?: React.ReactNode;
  exitHref: string;
  finalAction: React.ReactNode;
  /** Any quiet actions before the last step's main action. */
  finalSecondAction?: React.ReactNode;
  headerEnd?: React.ReactNode;
  hideBack?: boolean;
  items: StepsItem[];
  /** Where the steps were left, kept by a flow that draws them again when it comes back to them. */
  kept?: KeptStepsPlace;
  /** What the bar says over its buttons on every step, such as a save that didn't go through. */
  note?: React.ReactNode;
  /**
   * The last step's way on, drawn quiet and named `label`: "Skip" past a step still waiting, or
   * "Continue" beside a step's own main action.
   */
  renderQuietFinal?: (label: string) => React.ReactNode;
  /** Opens on the last step with nothing left to play, for a flow that came back to it. */
  startAtEnd?: boolean;
  /** What the steps are about, named in the header over their dots. */
  title?: string;
}) {
  const asideShown = useTaskAsideShown();
  const place = useStepsPlace({ asideShown, items, kept, startAtEnd });
  const { inner, item, phone, shown, shownKey, wide } = place;

  const [stepsLeft, setStepsLeft] = useState<string[]>(() =>
    startAtEnd ? items.map((step) => step.id) : [],
  );

  const stepRef = useRef<HTMLDivElement>(null);
  const focusedKey = useRef(items[0]?.id ?? "");

  /** Whatever a move leaves has played its celebration. */
  const leaving = (move: () => unknown) => () => {
    if (!stepsLeft.includes(shownKey)) {
      setStepsLeft([...stepsLeft, shownKey]);
    }

    move();
  };

  const back = leaving(place.back);
  const lastHere = asideShown ? place.isLastWide : place.isLastHere;

  useShortcut("previous", back);

  // Only to another screen: what ends the steps, sends or skips stays a press.
  useShortcut("next", leaving(place.opens ? place.open : place.next), {
    enabled: (place.opens || !lastHere) && !shown?.skippable,
  });

  useScreenAtTop(shownKey);

  useEffect(() => {
    if (focusedKey.current === shownKey) {
      return;
    }

    focusedKey.current = shownKey;
    return focusStepTitleWhenDrawn(stepRef.current);
  }, [shownKey]);

  if (!item || !shown) {
    return null;
  }

  return (
    <StepsGoToContext value={(id) => leaving(() => place.goTo(id))()}>
      <TaskFrame
        aside={aside}
        exitHref={exitHref}
        footer={
          <StepsShownContext value={(asideShown ? wide : phone).total}>
            <StepsBar
              ask={ask}
              back={{
                disabled: phone.back === -1 && inner === null,
                hidden: hideBack,
                onClick: back,
              }}
              finalAction={finalAction}
              finalSecondAction={finalSecondAction}
              isLastHere={place.isLastHere}
              isLastWide={place.isLastWide}
              next={leaving(place.next)}
              onOpen={place.opens ? leaving(place.open) : null}
              renderQuietFinal={renderQuietFinal}
              shown={shown}
            />
            {shown.option}
          </StepsShownContext>
        }
        footerNote={note}
        headerEnd={
          <>
            {headerEnd}
            {shown.menu ?? item.menu}
          </>
        }
        headerTitle={
          <StepsTitle {...place.dots} after={inner === null ? after : 0} title={title} />
        }
      >
        <div
          className="flex flex-1 flex-col gap-4"
          data-slot="steps-step"
          key={shownKey}
          ref={stepRef}
        >
          <CelebrationScope play={!stepsLeft.includes(shownKey)}>{shown.content}</CelebrationScope>
        </div>
      </TaskFrame>
    </StepsGoToContext>
  );
}
