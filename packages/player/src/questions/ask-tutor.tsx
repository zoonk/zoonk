"use client";

import {
  type LessonQuestionScreenKind,
  type TutorTarget,
} from "@zoonk/core/lesson-questions/contract";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { type TutorIdentity, useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { createContext, use, useMemo, useState } from "react";
import { type LessonTutorConfig } from "../lesson/tutor/lesson-tutor-context";
import { AskTutorButton, type AskTutorSize } from "./ask-tutor-button";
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

function useOpenDrawer(kind: ScreenKind) {
  const { open } = useLessonQuestionController();

  return () => {
    void questionPanel.load();
    open({ kind });
  };
}

const PRELOAD_ON_INTENT = {
  onFocus: preloadDrawer,
  onPointerDown: preloadDrawer,
  onPointerEnter: preloadDrawer,
};

function useAskLabel({ kind, name }: { kind: ScreenKind; name: string }) {
  const t = useExtracted();
  const isModule = useModuleSubject();

  switch (kind) {
    case "chapter":
      return t("Ask {name} about this chapter", { name });
    case "mock":
      return t("Ask {name} about this mock exam", { name });
    case "subject":
      return isModule
        ? t("Ask {name} about this module", { name })
        : t("Ask {name} about this subject", { name });
    default:
      return kind satisfies never;
  }
}

function AskTutorRow({ identity, kind }: { identity: TutorIdentity; kind: ScreenKind }) {
  const openDrawer = useOpenDrawer(kind);
  const label = useAskLabel({ kind, name: identity.name });

  return (
    <ListRowButton aria-haspopup="dialog" {...PRELOAD_ON_INTENT} onClick={openDrawer}>
      <ListRowLeading>
        <span aria-hidden="true" className="flex size-5 items-center justify-center *:size-5!">
          {identity.avatar}
        </span>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

function ScreenAskTutorButton({
  identity,
  kind,
  size,
}: {
  identity: TutorIdentity;
  kind: ScreenKind;
  size: AskTutorSize;
}) {
  const openDrawer = useOpenDrawer(kind);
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
      onClick={openDrawer}
      onIntent={preloadDrawer}
      size={size}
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

function AskTutorProvider({
  children,
  identity,
  target,
  tutor,
}: {
  children: React.ReactNode;
  identity: TutorIdentity;
  target: ScreenTarget;
  tutor: LessonTutorConfig;
}) {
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
    <LessonQuestionHostProvider connection={tutor.connection} host={host} target={target}>
      {children}
      <ScreenTutorDrawer identity={identity} navigation={tutor.navigation} />
    </LessonQuestionHostProvider>
  );
}

type SharedTutor = { identity: TutorIdentity; kind: ScreenTarget["kind"] };

const SharedTutorContext = createContext<SharedTutor | null>(null);

/**
 * One conversation for a screen that places the tutor's entry more than once (a bar on a phone, a
 * row in the side column from wide screens): every `AskTutorEntry` inside opens this one, so a
 * layout change that swaps the entry keeps what the learner asked. Keep `target` and `tutor` stable.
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

  return (
    <ModuleSubjectContext value={isModule}>
      <AskTutorProvider identity={identity} target={target} tutor={tutor}>
        <SharedTutorContext value={shared}>{children}</SharedTutorContext>
      </AskTutorProvider>
    </ModuleSubjectContext>
  );
}

/** An entry to the conversation of the `AskTutorScope` around it. */
export function AskTutorEntry({
  appearance = "button",
  size = "sm",
}: {
  appearance?: "button" | "row";
  size?: AskTutorSize;
}) {
  const shared = use(SharedTutorContext);

  if (!shared) {
    throw new Error("AskTutorEntry needs an AskTutorScope around it");
  }

  return appearance === "row" ? (
    <AskTutorRow identity={shared.identity} kind={shared.kind} />
  ) : (
    <ScreenAskTutorButton identity={shared.identity} kind={shared.kind} size={size} />
  );
}

/** Keep `target` and `tutor` stable across renders because requests follow their identity. */
export function AskTutor({
  appearance = "button",
  size = "sm",
  target,
  tutor,
}: {
  appearance?: "button" | "row";
  size?: AskTutorSize;
  target: ScreenTarget;
  tutor: LessonTutorConfig;
}) {
  const identity = useTutorIdentity(tutor.buddy);

  return (
    <AskTutorProvider identity={identity} target={target} tutor={tutor}>
      {appearance === "row" ? (
        <AskTutorRow identity={identity} kind={target.kind} />
      ) : (
        <ScreenAskTutorButton identity={identity} kind={target.kind} size={size} />
      )}
    </AskTutorProvider>
  );
}
