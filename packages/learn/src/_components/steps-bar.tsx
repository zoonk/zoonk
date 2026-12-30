"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { TaskMainButton } from "../shell/task-frame";
import { QuestionBack } from "./question-actions";
import { type StepsItem } from "./steps";
import { TaskActions } from "./task-layout";

function WideOnly({ children, when }: { children: React.ReactNode; when: boolean }) {
  return when ? <div className="without-aside:hidden contents">{children}</div> : children;
}

/** The last step's own actions replace the shared ones only on the arrangement where it's last. */
function getFinalActions({
  finalAction,
  finalSecondAction,
  isLastHere,
  isQuiet,
  item,
  quietFinal,
}: {
  finalAction: React.ReactNode;
  finalSecondAction: React.ReactNode;
  isLastHere: boolean;
  /** The step has a main action of its own, or still waits for something. */
  isQuiet: boolean;
  item: StepsItem;
  quietFinal: React.ReactNode;
}) {
  if (isQuiet && quietFinal) {
    return { main: quietFinal, second: null };
  }

  return isLastHere && item.finalAction
    ? { main: item.finalAction, second: item.finalSecondAction }
    : { main: finalAction, second: finalSecondAction };
}

/**
 * The server can't know the width, so each arrangement's last-step actions are drawn and CSS shows
 * one (`with-aside:hidden`, `without-aside:hidden`). A step whose own steps are still closed has the
 * action that opens them, and one with an `action` that, with the way on quiet beside it.
 */
export function StepsBar({
  ask,
  back,
  finalAction,
  finalSecondAction,
  isLastHere,
  isLastWide,
  next,
  onOpen,
  renderQuietFinal,
  shown,
}: {
  ask: React.ReactNode;
  back: { disabled: boolean; hidden: boolean; onClick: () => void };
  finalAction: React.ReactNode;
  finalSecondAction: React.ReactNode;
  isLastHere: boolean;
  isLastWide: boolean;
  next: () => void;
  /** Opens the shown step's own steps; null where it has none or they're open. */
  onOpen: (() => void) | null;
  renderQuietFinal?: (label: string) => React.ReactNode;
  shown: StepsItem;
}) {
  const t = useExtracted();
  const nextClassName = cn(isLastWide && "with-aside:hidden");

  const final = getFinalActions({
    finalAction,
    finalSecondAction,
    isLastHere,
    isQuiet: shown.skippable || onOpen !== null,
    item: shown,
    quietFinal: renderQuietFinal?.(shown.skippable ? t("Skip") : t("Continue")),
  });

  const ownAction = onOpen ? (
    <TaskMainButton onClick={onOpen}>{shown.inner?.label}</TaskMainButton>
  ) : (
    shown.action
  );

  const quietContinue = !isLastHere && (
    <Button className={nextClassName} size="xl" variant="outline" onClick={next}>
      {shown.skippable ? t("Skip") : t("Continue")}
    </Button>
  );

  const backButton = !back.hidden && (
    <QuestionBack disabled={back.disabled} label={t("Back")} onClick={back.onClick} />
  );

  if (ownAction) {
    return (
      <TaskActions
        ask={ask}
        back={backButton}
        secondary={
          <>
            {quietContinue}
            {isLastWide && <WideOnly when={!isLastHere}>{final.main}</WideOnly>}
          </>
        }
      >
        {ownAction}
      </TaskActions>
    );
  }

  return (
    <TaskActions ask={ask} back={backButton} secondary={isLastWide && isLastHere && final.second}>
      {isLastWide && !isLastHere && <WideOnly when>{final.second}</WideOnly>}
      {!isLastHere &&
        (shown.skippable ? (
          quietContinue
        ) : (
          <TaskMainButton className={nextClassName} onClick={next}>
            {shown.nextLabel ?? t("Continue")}
          </TaskMainButton>
        ))}
      {isLastWide && <WideOnly when={!isLastHere}>{final.main}</WideOnly>}
    </TaskActions>
  );
}
