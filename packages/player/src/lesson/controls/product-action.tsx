"use client";

import { type ProductAction as ProductActionContent } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { buttonVariants } from "@zoonk/ui/components/button";
import { EnterLink, type EnterLinkHostProps } from "@zoonk/ui/components/enter-button";
import { ShortcutKbd } from "@zoonk/ui/components/kbd";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LESSON_PRIMARY_ID, pressKeepingFocus } from "../_utils/lesson-focus";
import { endsInProduct } from "../_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type StepOf } from "../steps/lesson-step-view-props";

/** As wide as the bar's own main action. */
const MAIN_ACTION_CLASS = "min-h-11 grow lg:min-w-40 lg:shrink-0 lg:grow-0";

/** A page opens beside the lesson; a phone number or an email address opens no page at all. */
export function OutsideLink({
  children,
  ...props
}: EnterLinkHostProps & { "data-slot"?: string; id?: string }) {
  return (
    <a {...props} rel="noopener" target={props.href.startsWith("https:") ? "_blank" : undefined}>
      {children}
    </a>
  );
}

/** Opens the place a screen is about, beside the lesson. */
export function ProductLink({
  action: { label, url },
  className,
  onClick,
}: {
  action: ProductActionContent;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <OutsideLink
      className={cn(buttonVariants({ size: "lg", variant: "outline" }), "w-fit", className)}
      data-slot="product-link"
      href={url}
      onClick={onClick}
    >
      {label}
      <ArrowUpRightIcon aria-hidden="true" data-icon="inline-end" />
    </OutsideLink>
  );
}

/**
 * A screen can open the place it's about. On a lesson's last one that's what the lesson leads to, so
 * it takes the bar. On a ringed screen the picture is what's pressed, so the bar's own way on is
 * quiet.
 */
export function ProductAction({
  className,
  step,
}: {
  className?: string;
  step: StepOf<"explanation">;
}) {
  const t = useExtracted();
  const { actions, state } = useLessonPlayer();
  const { slots } = useLessonPlayerConfig();
  const { action, ring } = step.content;

  if (action && endsInProduct(state, step)) {
    return (
      <MainActionInBar>
        <EnterLink
          className={MAIN_ACTION_CLASS}
          href={action.url}
          id={LESSON_PRIMARY_ID}
          link={OutsideLink}
          onClick={slots.onProductOpen}
          size="xl"
        >
          <TaskActionLabel>{action.label}</TaskActionLabel>
        </EnterLink>
      </MainActionInBar>
    );
  }

  return (
    <>
      {action && (
        <ProductLink action={action} className={className} onClick={slots.onProductOpen} />
      )}
      {ring && (
        <MainActionInBar>
          <QuestionSecondAction
            aria-keyshortcuts={shortcutKeys("main")}
            className={MAIN_ACTION_CLASS}
            id={LESSON_PRIMARY_ID}
            keyHint={<ShortcutKbd shortcut="main" />}
            onClick={(event) => pressKeepingFocus(event, actions.continue)}
          >
            {t("Continue")}
          </QuestionSecondAction>
        </MainActionInBar>
      )}
    </>
  );
}
