"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  type ConversationActions,
  type ConversationHrefs,
  ConversationScreen,
} from "@zoonk/learn/language/conversation/conversation-screen";
import { type TappedCallAudio } from "@zoonk/learn/live-call/use-call-microphone";
import { AskCallTutorButton } from "@zoonk/player/questions/ask-call-tutor-button";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo, useState } from "react";
import { type TutorViewer } from "../components/learn/learner-ask-tutor";
import { useRouter } from "../i18n/navigation";
import { type CallOrigin, callHref } from "../lib/language/call-href";
import { readLearnerSummaryAgain } from "../lib/learner/learner-store";
import { MENU_URLS } from "../lib/menu-urls";
import {
  checkObjectivesAction,
  completeConversationAction,
  connectConversationAction,
  endConversationConnectionAction,
} from "./conversation-actions";

const tutorDrawer = createOnDemand(() => import("./conversation-tutor-drawer"));

function ConversationTutor({
  call,
  viewer,
}: {
  call: LanguageConversationView;
  viewer: Omit<TutorViewer, "goalId">;
}) {
  const [openRequest, setOpenRequest] = useState(0);
  const Drawer = tutorDrawer.useModule({ enabled: openRequest > 0 })?.ConversationTutorDrawer;

  return (
    <>
      <AskCallTutorButton
        buddy={viewer.buddy}
        call={call}
        onClick={() => {
          void tutorDrawer.load();
          setOpenRequest((count) => count + 1);
        }}
      />
      {Drawer && <Drawer call={call} openRequest={openRequest} viewer={viewer} />}
    </>
  );
}

/** A mock's task goes back to its exam: only a task practiced on its own leads to the next one. */
function getTaskHrefs({
  back,
  conversation: { examTask, goalId },
  from,
}: {
  back: string;
  conversation: LanguageConversationView;
  from: CallOrigin;
}): ConversationHrefs {
  return {
    exit: back,
    next: back,
    nextTask:
      goalId && !examTask?.sectionId
        ? (task) => callHref({ from, source: { goalId, kind: "examSpeaking", task } })
        : undefined,
  };
}

function getSpeakingHrefs(conversation: LanguageConversationView): ConversationHrefs {
  const back = conversation.examTask ? MENU_URLS.speakingExam : MENU_URLS.speaking;
  return getTaskHrefs({ back, conversation, from: "speaking" });
}

function getHrefs({
  conversation,
  from,
  fromMock,
}: {
  conversation: LanguageConversationView;
  from?: CallOrigin;
  fromMock: string | null;
}): ConversationHrefs {
  if (fromMock) {
    return { exit: `/mock/${fromMock}`, next: `/mock/${fromMock}` };
  }

  if (from === "calls") {
    return getTaskHrefs({ back: MENU_URLS.calls, conversation, from });
  }

  if (from === "speaking") {
    return getSpeakingHrefs(conversation);
  }

  if (from === "buddy") {
    return { exit: "/buddy", next: "/buddy" };
  }

  if (conversation.kind === "checkpoint" || conversation.planned) {
    return { exit: "/learn", next: "/session" };
  }

  if (conversation.unit) {
    const unit = `/content/units/${conversation.unit.chapterId}`;
    return { exit: unit, next: unit };
  }

  if (from === "exam") {
    return getTaskHrefs({ back: MENU_URLS.exam, conversation, from });
  }

  if (conversation.examTask) {
    return getSpeakingHrefs(conversation);
  }

  return { exit: "/plan", next: "/plan" };
}

export function ConversationClient({
  callAudio,
  conversation,
  from,
  fromMock,
  tutor,
}: {
  callAudio?: TappedCallAudio;
  conversation: LanguageConversationView;
  from?: CallOrigin;
  fromMock: string | null;
  tutor: Omit<TutorViewer, "goalId">;
}) {
  const router = useRouter();
  const locale = useAppLocale();
  const { id } = conversation;

  const actions = useMemo<ConversationActions>(
    () => ({
      checkObjectives: (input) => checkObjectivesAction(id, input),
      complete: async (input) => {
        const saved = await completeConversationAction(id, {
          ...input,
          timeZone: getLocalTimeZone(),
        });

        if (saved.status === "completed") {
          readLearnerSummaryAgain();
        }

        return saved;
      },
      connect: () => connectConversationAction({ conversationId: id, locale }),
      end: (connectionId) => endConversationConnectionAction(id, connectionId),
    }),
    [id, locale],
  );

  const ask = (call: LanguageConversationView) => <ConversationTutor call={call} viewer={tutor} />;

  return (
    <ConversationScreen
      actions={actions}
      ask={ask}
      buddy={tutor.buddy}
      callAudio={callAudio}
      conversation={conversation}
      hrefs={getHrefs({ conversation, from, fromMock })}
      openMock={(mockId) => router.replace(`/mock/${mockId}`)}
    />
  );
}
