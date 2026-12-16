"use client";

import { Button } from "@zoonk/ui/components/button";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useShortcut } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { createContext, use, useEffect, useRef, useState } from "react";
import { getStepMoves } from "../_utils/step-moves";
import { TaskFrame, type TaskFrameAside, TaskMainButton } from "../shell/task-frame";
import { QuestionBack } from "./question-actions";
import { STEP_TITLE_SLOT } from "./step-card";
import { StepDots } from "./step-dots";
import { useTaskAsideShown } from "./task-header";
import { TASK_TITLE_CLASS, TaskActions } from "./task-layout";

export type StepsItem = {
  action?: React.ReactNode;
  /** The last step's own actions, in place of `finalAction` while it asks something. */
  finalAction?: React.ReactNode;
  finalSecondAction?: React.ReactNode;
  beside?: boolean;
  content: React.ReactNode;
  id: string;
  /** The step's own "…", which ends the header while the step shows. */
  menu?: React.ReactNode;
  /** What the way on is called when it isn't the last step: the next step's name, if it has one. */
  nextLabel?: string;
  skippable?: boolean;
  option?: React.ReactNode;
};

const StepsShownContext = createContext(1);

/** How many screens the steps around this are, at this width. */
export function useStepsShown(): number {
  return use(StepsShownContext);
}

export function focusStepTitle(container: HTMLElement | null) {
  container
    ?.querySelector<HTMLElement>(`[data-slot="${STEP_TITLE_SLOT}"]`)
    ?.focus({ preventScroll: true });
}

/** The last step's own actions replace the shared ones only on the arrangement where it's last. */
function getFinalActions({
  finalAction,
  finalSecondAction,
  isLastHere,
  item,
  skipFinalAction,
}: {
  finalAction: React.ReactNode;
  finalSecondAction: React.ReactNode;
  isLastHere: boolean;
  item: StepsItem;
  skipFinalAction: React.ReactNode;
}) {
  if (item.skippable && skipFinalAction) {
    return { main: skipFinalAction, second: null };
  }

  return isLastHere && item.finalAction
    ? { main: item.finalAction, second: item.finalSecondAction }
    : { main: finalAction, second: finalSecondAction };
}

function WideOnly({ children, when }: { children: React.ReactNode; when: boolean }) {
  return when ? <div className="without-aside:hidden contents">{children}</div> : children;
}

type StepMoves = ReturnType<typeof getStepMoves>;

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
  phone: StepMoves;
  split: boolean;
  title: string | undefined;
  wide: StepMoves;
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
  skipFinalAction,
  items,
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
  skipFinalAction?: React.ReactNode;
  items: StepsItem[];
  /** Opens on the last step with nothing left to play, for a flow that came back to it. */
  startAtEnd?: boolean;
  /** What the steps are about, named in the header over their dots. */
  title?: string;
}) {
  const t = useExtracted();
  const asideShown = useTaskAsideShown();
  const [index, setIndex] = useState(startAtEnd ? items.length - 1 : 0);

  const [stepsLeft, setStepsLeft] = useState<string[]>(() =>
    startAtEnd ? items.map((step) => step.id) : [],
  );

  const stepRef = useRef<HTMLDivElement>(null);
  const focusedIndex = useRef(0);
  const reached = Math.min(index, items.length - 1);

  const current =
    asideShown && items[reached]?.beside
      ? Math.max(
          items.findLastIndex((step, position) => position < reached && !step.beside),
          0,
        )
      : reached;

  const item = items[current];
  const phone = getStepMoves({ current, steps: items, wide: false });
  const wide = getStepMoves({ current, steps: items, wide: true });
  // The server can't know the width, so each arrangement's last-step actions are drawn and CSS
  // shows one (`with-aside:hidden`, `without-aside:hidden`).
  const split = items.some((step) => step.beside);
  const isLastHere = phone.next === -1;
  const isLastWide = wide.next === -1;

  // The width is known by the time a key or a tap moves a step.
  const move = (to: "back" | "next") => {
    const target = (asideShown ? wide : phone)[to];

    if (target === -1) {
      return false;
    }

    if (item && !stepsLeft.includes(item.id)) {
      setStepsLeft([...stepsLeft, item.id]);
    }

    setIndex(target);
  };

  const back = () => move("back");

  useShortcut("previous", back);

  useEffect(() => {
    if (focusedIndex.current === current) {
      return;
    }

    focusedIndex.current = current;
    focusStepTitle(stepRef.current);
  }, [current]);

  if (!item) {
    return null;
  }

  const nextClassName = cn(isLastWide && "with-aside:hidden");

  const final = getFinalActions({
    finalAction,
    finalSecondAction,
    isLastHere,
    item,
    skipFinalAction,
  });

  return (
    <TaskFrame
      aside={aside}
      exitHref={exitHref}
      footer={
        <StepsShownContext value={(asideShown ? wide : phone).total}>
          <TaskActions
            ask={ask}
            back={
              !hideBack && (
                <QuestionBack disabled={phone.back === -1} label={t("Back")} onClick={back} />
              )
            }
            secondary={isLastWide && isLastHere && final.second}
          >
            {isLastWide && !isLastHere && <WideOnly when>{final.second}</WideOnly>}
            {item.action}
            {!isLastHere &&
              (item.skippable ? (
                <Button
                  className={nextClassName}
                  size="xl"
                  variant="outline"
                  onClick={() => move("next")}
                >
                  {t("Skip")}
                </Button>
              ) : (
                <TaskMainButton className={nextClassName} onClick={() => move("next")}>
                  {item.nextLabel ?? t("Continue")}
                </TaskMainButton>
              ))}
            {isLastWide && <WideOnly when={!isLastHere}>{final.main}</WideOnly>}
          </TaskActions>
          {item.option}
        </StepsShownContext>
      }
      headerEnd={
        <>
          {headerEnd}
          {item.menu}
        </>
      }
      headerTitle={
        <StepsTitle after={after} phone={phone} split={split} title={title} wide={wide} />
      }
    >
      <div
        className="flex flex-1 flex-col gap-4"
        data-slot="steps-step"
        key={item.id}
        ref={stepRef}
      >
        <CelebrationScope play={!stepsLeft.includes(item.id)}>{item.content}</CelebrationScope>
      </div>
    </TaskFrame>
  );
}
