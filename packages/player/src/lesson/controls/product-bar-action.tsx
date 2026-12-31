"use client";

import { type StepContentByKind } from "@zoonk/core/library/steps/contract/step-contract";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { EnterLink, type EnterLinkHostProps } from "@zoonk/ui/components/enter-button";
import { ShortcutKbd } from "@zoonk/ui/components/kbd";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { useExtracted } from "next-intl";
import { LESSON_PRIMARY_ID, pressKeepingFocus } from "../_utils/lesson-focus";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";

/** As wide as the bar's own main action. */
const MAIN_ACTION_CLASS = "min-h-11 grow lg:min-w-40 lg:shrink-0 lg:grow-0";

/** A page opens beside the lesson; a phone number or an email address opens no page at all. */
function OutsideLink({ children, ...props }: EnterLinkHostProps & { id?: string }) {
  return (
    <a {...props} rel="noopener" target={props.href.startsWith("https:") ? "_blank" : undefined}>
      {children}
    </a>
  );
}

/**
 * On a ringed screen the picture is what's pressed, so the bar's own way on is quiet. The last
 * screen of a company's lesson leads into its product instead.
 */
export function ProductBarAction({
  content: { action, ring },
}: {
  content: StepContentByKind["explanation"];
}) {
  const t = useExtracted();
  const { actions } = useLessonPlayer();
  const { slots } = useLessonPlayerConfig();

  if (action) {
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

  return ring ? (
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
  ) : null;
}
