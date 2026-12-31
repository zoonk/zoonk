"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { SkillTestRun } from "@zoonk/learn/skill-test/skill-test-run";
import {
  type SkillTestActions,
  type SkillTestPerson,
  type SkillTestSaved,
  type SkillTestView,
} from "@zoonk/learn/skill-test/skill-test-types";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import {
  connectConversationAction,
  endConversationConnectionAction,
} from "../conversation/conversation-actions";
import { useRouter } from "../i18n/navigation";
import { useSendGoal } from "../lib/goals/use-send-goal";
import { getOwnSkillsHref } from "../people/person-href";
import {
  answerSkillTestAction,
  finishSkillTestAction,
  readSkillTestAction,
  resumeSkillTestAction,
  saveSkillTestTextAction,
  sendSkillTestTalkAction,
  showPassedSkillAction,
} from "./skill-test-actions";

export function SkillTestClient({
  currentGoalId,
  exitHref,
  initial,
  person,
}: {
  currentGoalId: string | null;
  exitHref: string;
  initial: SkillTestView;
  person: SkillTestPerson;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const sendGoal = useSendGoal();
  const { id, target, title } = initial;

  const actions = useMemo<SkillTestActions>(() => {
    const call = { current: null as LanguageConversationView | null };

    /** The call belongs to the sitting, whose reads hand it over once its part comes. */
    const keepCall = (view: SkillTestView | null) => {
      call.current = view?.conversation ?? call.current;
      return view;
    };

    const keepSaved = (saved: SkillTestSaved | null) => {
      keepCall(saved?.view ?? null);
      return saved;
    };

    keepCall(initial);

    return {
      answer: async (answer) => keepSaved(await answerSkillTestAction(id, answer)),
      call: {
        connect: () =>
          connectConversationAction({ conversationId: call.current?.id ?? "", locale }),
        end: (connectionId) =>
          endConversationConnectionAction(call.current?.id ?? "", connectionId),
      },
      finish: () => finishSkillTestAction(id),
      read: async () => keepCall(await readSkillTestAction(id)),
      resume: async () => keepCall(await resumeSkillTestAction(id)),
      saveText: async (text) =>
        (await saveSkillTestTextAction(id, { isDone: false, text }))?.isSaved === true,
      sendTalk: async () => keepCall(await sendSkillTestTalkAction(id)),
      sendText: async (text) =>
        keepSaved(await saveSkillTestTextAction(id, { isDone: true, text })),
    };
  }, [id, initial, locale]);

  const learn = (goalId: string | null) => {
    if (goalId && goalId === currentGoalId) {
      router.push("/learn");
      return;
    }

    const subject =
      target.kind === "languageLevel"
        ? getLanguageNameInSentence({ targetLanguage: target.targetLanguage, userLanguage: locale })
        : (title ?? "");

    sendGoal(
      t({
        description:
          "The goal somebody's plan starts from, in the learner's own voice. {skill} is what they want to learn.",
        message: "Learn {skill}",
        values: { skill: subject },
      }),
    );
  };

  return (
    <SkillTestRun
      actions={actions}
      exitHref={exitHref}
      initial={initial}
      onLearn={learn}
      onShow={async () => {
        const shown = await showPassedSkillAction(id);

        if (shown) {
          router.push(getOwnSkillsHref(shown.username));
        }

        return shown !== null;
      }}
      person={person}
    />
  );
}
