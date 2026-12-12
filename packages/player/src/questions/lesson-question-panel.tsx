"use client";

import { BUDDY_NAME_CLASS, BuddyIdentityRow } from "@zoonk/learn/buddies/buddy-identity-row";
import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { getLessonFocusTarget } from "../lesson/_utils/lesson-focus";
import { QuestionComposer } from "./lesson-question-composer";
import {
  type LessonQuestionNavigation,
  LessonQuestionNavigationContext,
  useLessonQuestionNavigation,
} from "./lesson-question-navigation";
import { useLessonQuestionController } from "./lesson-question-provider";
import { QuestionThread } from "./lesson-question-thread";
import { THREAD_SIDE_CLASS } from "./lesson-question-thread-viewport";
import { useModuleSubject } from "./module-subject";
import { type LessonQuestionController } from "./use-lesson-questions";

function LessonQuestionPanelDescription({
  context,
}: {
  context: LessonQuestionController["state"]["context"];
}) {
  const t = useExtracted();
  const isModule = useModuleSubject();
  const { call } = useLessonQuestionNavigation();

  switch (context.kind) {
    case "answer":
      return t("Ask about your answer");
    case "step":
      return t("Ask about this screen");
    case "call":
      return call?.description;
    case "chapter":
      return t("Ask questions about this chapter");
    case "lesson":
      return t("Ask questions about this lesson");
    case "mock":
      return t("Ask questions about this mock exam");
    case "plan":
      return t("Ask questions about your plan");
    case "subject":
      return isModule
        ? t("Ask questions about this module")
        : t("Ask questions about this subject");
    case "item":
      return t("Ask about this question");
    default:
      return context satisfies never;
  }
}

function LessonQuestionPanelHeader({
  controller,
  identity,
}: {
  controller: LessonQuestionController;
  identity: TutorIdentity;
}) {
  const t = useExtracted();

  return (
    <DrawerHeader
      className={cn(THREAD_SIDE_CLASS, "border-border items-center border-b pt-2")}
      closeLabel={t("Close questions")}
    >
      {controller.canAskQuestions ? (
        <BuddyIdentityRow
          description={
            <DrawerDescription
              className={controller.state.context.kind === "call" ? "text-xs" : "sr-only"}
            >
              <LessonQuestionPanelDescription context={controller.state.context} />
            </DrawerDescription>
          }
          face={identity.avatar}
          title={<DrawerTitle className={BUDDY_NAME_CLASS}>{identity.name}</DrawerTitle>}
        />
      ) : (
        <DrawerTitle className={BUDDY_NAME_CLASS}>
          {t("Ask {name} with a free account", { name: identity.name })}
        </DrawerTitle>
      )}
    </DrawerHeader>
  );
}

function getFinalFocus(): HTMLElement | true {
  return getLessonFocusTarget() ?? true;
}

function keepThreadInView(body: HTMLDivElement | null) {
  if (!body) {
    return;
  }

  const observer = new ResizeObserver(() => {
    const thread = body.querySelector("[data-slot=drawer-content]");

    const hiddenBelow =
      (thread?.getBoundingClientRect().bottom ?? 0) - body.getBoundingClientRect().bottom;

    if (hiddenBelow > 0) {
      body.scrollTop += hiddenBelow;
    }
  });

  observer.observe(body);
  return () => observer.disconnect();
}

/** Where the composer goes, and a guest's way to an account in its place. */
const FOOT_CLASS = cn(
  THREAD_SIDE_CLASS,
  "shrink-0 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
);

export function LessonQuestionDrawer({
  identity,
  navigation,
  open,
  quote,
}: {
  identity: TutorIdentity;
  navigation: LessonQuestionNavigation;
  open: boolean;
  quote?: React.ReactNode;
}) {
  const t = useExtracted();
  const controller = useLessonQuestionController();
  const { canAskQuestions } = controller;

  return (
    <LessonQuestionNavigationContext value={navigation}>
      <Drawer onOpenChange={(next) => !next && controller.close()} open={open}>
        <DrawerPopup
          className="h-[max(70dvh,27rem)] max-h-[calc(100dvh-1rem)] outline-none sm:max-h-[calc(100dvh-2rem)]"
          data-slot="lesson-question-drawer"
          finalFocus={getFinalFocus}
          opensOnField={false}
        >
          {/* When the sheet is short (landscape, large text, a keyboard), the header scrolls away instead of leaving the thread no room. */}
          <div
            className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain *:shrink-0"
            ref={keepThreadInView}
          >
            <LessonQuestionPanelHeader controller={controller} identity={identity} />

            <DrawerContent className="min-h-[min(100%,8rem)] flex-1 overflow-hidden px-0 pb-0">
              <QuestionThread identity={identity} quote={quote} />
            </DrawerContent>
          </div>

          {canAskQuestions ? (
            <QuestionComposer
              className={FOOT_CLASS}
              controller={controller}
              placeholder={t("Ask {name}", { name: identity.name })}
            />
          ) : (
            <div className={FOOT_CLASS}>
              <DocumentLink
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-auto min-h-11 w-full py-2 wrap-anywhere whitespace-normal",
                )}
                href={navigation.loginHref}
              >
                {t("Create a free account")}
              </DocumentLink>
            </div>
          )}
        </DrawerPopup>
      </Drawer>
    </LessonQuestionNavigationContext>
  );
}
