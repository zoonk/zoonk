"use client";

import {
  type LessonQuestionScreenKind,
  type TutorTarget,
} from "@zoonk/core/lesson-questions/contract";
import { type TutorIdentity, useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { createContext, use, useMemo, useState } from "react";
import { type LessonTutorConfig } from "../lesson/tutor/lesson-tutor-context";
import { AskTutorButton } from "./ask-tutor-button";
import {
  LessonQuestionHostProvider,
  useLessonQuestionController,
} from "./lesson-question-provider";
import { ModuleSubjectContext, useModuleSubject } from "./module-subject";
import { preloadTutorMarkdown } from "./tutor-markdown-preload";

/** The plan's conversations are the buddy's page, never a drawer over another screen. */
type ScreenKind = Exclude<LessonQuestionScreenKind, "call" | "plan">;

type ScreenTarget = Extract<TutorTarget, { kind: ScreenKind }>;

const questionPanel = createOnDemand(() => import("./lesson-question-panel"));

function preloadDrawer() {
  void questionPanel.load();
  preloadTutorMarkdown();
}

function ScreenAskTutorButton({ identity, kind }: { identity: TutorIdentity; kind: ScreenKind }) {
  const { open } = useLessonQuestionController();
  const t = useExtracted();
  const isModule = useModuleSubject();

  const about = {
    chapter: t("About this chapter"),
    mock: t("About this mock exam"),
    subject: isModule ? t("About this module") : t("About this subject"),
  }[kind];

  return (
    <AskTutorButton
      identity={identity}
      about={about}
      onClick={() => {
        void questionPanel.load();
        open({ kind });
      }}
      onIntent={preloadDrawer}
    />
  );
}

function ScreenTutorDrawer({
  identity,
  navigation,
}: {
  identity: TutorIdentity;
  navigation: LessonTutorConfig["navigation"];
}) {
  const { state } = useLessonQuestionController();
  const [opened, setOpened] = useState(false);

  if (state.isOpen && !opened) {
    setOpened(true);
  }

  const Drawer = questionPanel.useModule({ enabled: opened })?.LessonQuestionDrawer;

  if (!Drawer) {
    return null;
  }

  return <Drawer identity={identity} navigation={navigation} open={state.isOpen} />;
}

type SharedTutor = { identity: TutorIdentity; kind: ScreenTarget["kind"] };

const SharedTutorContext = createContext<SharedTutor | null>(null);

/**
 * One conversation for a screen that swaps the bar its `AskTutorEntry` sits in, so what the learner
 * asked stays through the swap. Keep `target` and `tutor` stable: requests follow their identity.
 * `isModule`: the target is a subject of a plan that isn't for an exam, which calls it a module.
 */
export function AskTutorScope({
  children,
  isModule = false,
  target,
  tutor,
}: {
  children: React.ReactNode;
  isModule?: boolean;
  target: ScreenTarget;
  tutor: LessonTutorConfig;
}) {
  const identity = useTutorIdentity(tutor.buddy);
  const shared = useMemo(() => ({ identity, kind: target.kind }), [identity, target.kind]);

  const host = useMemo(
    () => ({
      activeContext: { kind: target.kind },
      canAskQuestions: tutor.canAsk,
      lessonStepIds: [],
      preload: false,
    }),
    [target.kind, tutor.canAsk],
  );

  return (
    <ModuleSubjectContext value={isModule}>
      <LessonQuestionHostProvider connection={tutor.connection} host={host} target={target}>
        <SharedTutorContext value={shared}>{children}</SharedTutorContext>
        <ScreenTutorDrawer identity={identity} navigation={tutor.navigation} />
      </LessonQuestionHostProvider>
    </ModuleSubjectContext>
  );
}

/** An entry to the conversation of the `AskTutorScope` around it. */
export function AskTutorEntry() {
  const shared = use(SharedTutorContext);

  if (!shared) {
    throw new Error("AskTutorEntry needs an AskTutorScope around it");
  }

  return <ScreenAskTutorButton identity={shared.identity} kind={shared.kind} />;
}

/** Keep `target` and `tutor` stable across renders because requests follow their identity. */
export function AskTutor({ target, tutor }: { target: ScreenTarget; tutor: LessonTutorConfig }) {
  return (
    <AskTutorScope target={target} tutor={tutor}>
      {/* oxlint-disable-next-line zoonk/buddy-in-ask -- This is the `ask` a bar seats. */}
      <AskTutorEntry />
    </AskTutorScope>
  );
}
