"use client";

import { MainAskTutor, type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useRouter } from "@/i18n/navigation";
import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  type ConversationActions,
  type ConversationHrefs,
  ConversationScreen,
  type TappedCallAudio,
} from "@zoonk/learn/language/conversation/conversation-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useMemo } from "react";
import {
  checkObjectivesAction,
  completeConversationAction,
  connectConversationAction,
  endConversationConnectionAction,
} from "./conversation-actions";

function getHrefs({
  conversation,
  fromExam,
  fromMock,
}: {
  conversation: LanguageConversationView;
  fromExam: boolean;
  fromMock: string | null;
}): ConversationHrefs {
  if (fromMock) {
    return { exit: `/mock/${fromMock}`, next: `/mock/${fromMock}` };
  }

  if (conversation.kind === "checkpoint") {
    return { exit: "/today", next: "/session" };
  }

  if (conversation.unit) {
    const unit = `/content/units/${conversation.unit.chapterId}`;
    return { exit: unit, next: unit };
  }

  if (fromExam) {
    return { exit: "/exam", next: "/exam", nextTask: (task) => `/exam?task=${task}` };
  }

  if (conversation.examTask) {
    return { exit: "/speaking", next: "/speaking", nextTask: (task) => `/speaking?task=${task}` };
  }

  return { exit: "/plan", next: "/plan" };
}

export function ConversationClient({
  callAudio,
  conversation,
  fromExam,
  fromMock,
  tutor,
}: {
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  fromExam: boolean;
  fromMock: string | null;
  tutor: Omit<TutorViewer, "goalId">;
}) {
  const router = useRouter();
  const locale = useAppLocale();
  const startConversation = useOpenLanguageConversation(fromExam ? { from: "exam" } : {});
  const { examTask, goalId, id, kind } = conversation;
  const examTaskKey = examTask && examTask.sectionId === null ? examTask.task.key : null;

  const actions = useMemo<ConversationActions>(
    () => ({
      checkObjectives: (input) => checkObjectivesAction(id, input),
      complete: (input) =>
        completeConversationAction(id, { ...input, timeZone: getLocalTimeZone() }),
      connect: (input) => connectConversationAction({ conversationId: id, input, locale }),
      end: (connectionId) => endConversationConnectionAction(id, connectionId),
      ...(kind === "speakingMock" && goalId
        ? { startAgain: () => startConversation({ goalId, kind: "speakingMock" }) }
        : {}),
      ...(examTaskKey && goalId
        ? {
            startAgain: () =>
              startConversation({ goalId, kind: "examSpeaking", task: examTaskKey }),
          }
        : {}),
    }),
    [examTaskKey, goalId, id, kind, locale, startConversation],
  );

  const target = useMemo(() => ({ callId: id, kind: "call" as const }), [id]);

  // The buddy acts on the call's own goal, which can differ from the learner's active one.
  const ask = useCallback(
    (call: LanguageConversationView) => (
      <MainAskTutor {...tutor} call={call} goalId={call.goalId} size="task" target={target} />
    ),
    [target, tutor],
  );

  return (
    <ConversationScreen
      actions={actions}
      ask={ask}
      buddy={tutor.buddy}
      callAudio={callAudio}
      conversation={conversation}
      hrefs={getHrefs({ conversation, fromExam, fromMock })}
      openMock={(mockId) => router.replace(`/mock/${mockId}`)}
    />
  );
}
