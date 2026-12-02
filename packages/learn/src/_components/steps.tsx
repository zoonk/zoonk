"use client";

import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useShortcut } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { getStepMoves } from "../_utils/step-moves";
import { CeremonyClosingContext, useClosedOnReturn } from "../ceremonies/ceremony-closing";
import { TaskFrame, type TaskFrameAside, TaskMainButton } from "../shell/task-frame";
import { BackWithSecondAction, QuestionBack } from "./question-actions";
import { STEP_TITLE_SLOT } from "./step-card";
import { StepDots } from "./step-dots";
import { useTaskAsideShown } from "./task-header";
import { TaskActions } from "./task-layout";

export type StepsItem = {
  action?: React.ReactNode;
  /** The last step's own actions, in place of `finalAction` while it asks something. */
  finalAction?: React.ReactNode;
  finalSecondAction?: React.ReactNode;
  beside?: boolean;
  content: React.ReactNode;
  id: string;
  /** What the way on is called when it isn't the last step: the next step's name, if it has one. */
  nextLabel?: string;
  option?: React.ReactNode;
  moment?: (close: () => void) => React.ReactNode;
};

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
}: {
  finalAction: React.ReactNode;
  finalSecondAction: React.ReactNode;
  isLastHere: boolean;
  item: StepsItem;
}) {
  return isLastHere && item.finalAction
    ? { main: item.finalAction, second: item.finalSecondAction }
    : { main: finalAction, second: finalSecondAction };
}

function WideOnly({ children, when }: { children: React.ReactNode; when: boolean }) {
  return when ? <div className="without-aside:hidden contents">{children}</div> : children;
}

function useStepMoment(item: StepsItem | undefined) {
  const [shown, setShown] = useState<string[]>([]);
  const [closing, setClosing] = useState<string | null>(null);

  useClosedOnReturn(() => {
    if (item?.moment) {
      setShown((ids) => [...ids, item.id]);
    }
  });

  if (!item?.moment || shown.includes(item.id)) {
    return { moment: null, shown, showsStep: true };
  }

  const { id } = item;

  return {
    moment: (
      <CeremonyClosingContext value={() => setClosing(id)}>
        {item.moment(() => setShown((ids) => [...ids, id]))}
      </CeremonyClosingContext>
    ),
    shown,
    showsStep: closing === id,
  };
}

export function Steps({
  aside,
  ask,
  exitHref,
  finalAction,
  finalOptions,
  finalSecondAction,
  headerEnd,
  items,
  title,
}: {
  aside?: TaskFrameAside | null;
  ask?: React.ReactNode;
  exitHref: string;
  finalAction: React.ReactNode;
  finalOptions?: React.ReactNode;
  /** The bar's outlined second action on the last step (`BAR_SECOND_ACTION_CLASS`). */
  finalSecondAction?: React.ReactNode;
  headerEnd?: React.ReactNode;
  items: StepsItem[];
  /** What the steps are about, named in the header over their dots. */
  title?: string;
}) {
  const t = useExtracted();
  const asideShown = useTaskAsideShown();
  const [index, setIndex] = useState(0);
  const [stepsLeft, setStepsLeft] = useState<string[]>([]);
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
  const { moment, showsStep, shown: momentsShown } = useStepMoment(item);
  const phone = getStepMoves({ current, steps: items, wide: false });
  const wide = getStepMoves({ current, steps: items, wide: true });
  // The server can't know the width, so each arrangement's dots and last-step actions are drawn and
  // CSS shows one (`with-aside:hidden`, `without-aside:hidden`).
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

  useEffect(() => {
    if (momentsShown.length > 0) {
      focusStepTitle(stepRef.current);
    }
  }, [momentsShown]);

  if (!item) {
    return null;
  }

  const final = getFinalActions({ finalAction, finalSecondAction, isLastHere, item });

  return (
    <TaskFrame
      aside={aside}
      exitHref={exitHref}
      footer={
        showsStep ? (
          <>
            <TaskActions ask={ask}>
              <BackWithSecondAction
                back={
                  <QuestionBack disabled={phone.back === -1} label={t("Back")} onClick={back} />
                }
              >
                {isLastWide && <WideOnly when={!isLastHere}>{final.second}</WideOnly>}
              </BackWithSecondAction>
              {item.action}
              {!isLastHere && (
                <TaskMainButton
                  className={cn(isLastWide && "with-aside:hidden")}
                  onClick={() => move("next")}
                >
                  {item.nextLabel ?? t("Continue")}
                </TaskMainButton>
              )}
              {isLastWide && <WideOnly when={!isLastHere}>{final.main}</WideOnly>}
            </TaskActions>
            {item.option}
            {isLastWide && <WideOnly when={!isLastHere}>{finalOptions}</WideOnly>}
          </>
        ) : null
      }
      headerEnd={headerEnd}
      headerTitle={
        title || phone.total > 1 ? (
          <span className="flex flex-col items-center gap-1.5">
            {title && <span className="max-w-full truncate">{title}</span>}
            {phone.total > 1 && (
              <StepDots
                className={cn(split && "with-aside:hidden")}
                current={phone.position}
                total={phone.total}
              />
            )}
            {split && wide.total > 1 && (
              <StepDots
                className="without-aside:hidden"
                current={wide.position}
                total={wide.total}
              />
            )}
          </span>
        ) : null
      }
    >
      {showsStep && (
        <div className="flex flex-col gap-4" data-slot="steps-step" key={item.id} ref={stepRef}>
          <CelebrationScope play={!stepsLeft.includes(item.id)}>{item.content}</CelebrationScope>
        </div>
      )}
      {moment}
    </TaskFrame>
  );
}
