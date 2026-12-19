"use client";

import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { type CallOrigin, callHref } from "@/lib/language/call-href";
import { readLearnerSummaryAgain } from "@/lib/learner/learner-store";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  type ConversationActions,
  type ConversationHrefs,
  ConversationScreen,
  type TappedCallAudio,
} from "@zoonk/learn/language/conversation/conversation-screen";
import { AskCallTutorButton } from "@zoonk/player/questions/ask-call-tutor-button";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useMemo, useState } from "react";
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

  if (from === "speaking") {
    return { exit: "/speaking", next: "/speaking", nextTask: (task) => `/speaking?task=${task}` };
  }

  if (from === "buddy") {
    return { exit: "/buddy", next: "/buddy" };
  }

  if (conversation.kind === "checkpoint" || conversation.planned) {
    return { exit: "/today", next: "/session" };
  }

  if (conversation.unit) {
    const unit = `/content/units/${conversation.unit.chapterId}`;
    return { exit: unit, next: unit };
  }

  if (from === "exam") {
    return { exit: "/exam", next: "/exam", nextTask: (task) => `/exam?task=${task}` };
  }

  if (conversation.examTask) {
    return { exit: "/speaking", next: "/speaking", nextTask: (task) => `/speaking?task=${task}` };
  }

  return { exit: "/plan", next: "/plan" };
}

function resultLinks({
  conversation,
  from,
}: {
  conversation: LanguageConversationView;
  from?: CallOrigin;
}) {
  const { examTask, goalId, kind, scenarioId, unit } = conversation;

  if (conversation.locked) {
    return {};
  }

  const origin = from ?? (unit ? "unit" : "speaking");
  const history = goalId && from !== "exam" && !examTask?.sectionId ? "/speaking#calls" : undefined;

  if (examTask && goalId && !examTask.sectionId) {
    return {
      history,
      replay: callHref({
        from: origin,
        source: { goalId, kind: "examSpeaking", task: examTask.task.key },
      }),
    };
  }

  if (kind === "speakingMock" && goalId) {
    return { history, replay: callHref({ from: origin, source: { goalId, kind } }) };
  }

  if (scenarioId && goalId) {
    return {
      history,
      replay: callHref({ from: origin, source: { goalId, kind: "personal", scenarioId } }),
    };
  }

  if (unit) {
    return {
      history,
      replay: callHref({
        from: origin,
        source: { chapterId: unit.chapterId, goalId: goalId ?? undefined, kind: "practice" },
      }),
    };
  }

  return { history };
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
        const saved = await noteAppWrite(
          completeConversationAction(id, { ...input, timeZone: getLocalTimeZone() }),
        );

        if (saved.status === "completed") {
          readLearnerSummaryAgain();
        }

        return saved;
      },
      connect: (input) =>
        noteAppWrite(connectConversationAction({ conversationId: id, input, locale })),
      end: (connectionId) => noteAppWrite(endConversationConnectionAction(id, connectionId)),
    }),
    [id, locale],
  );

  const ask = useCallback(
    (call: LanguageConversationView) => <ConversationTutor call={call} viewer={tutor} />,
    [tutor],
  );

  return (
    <ConversationScreen
      actions={actions}
      ask={ask}
      buddy={tutor.buddy}
      callAudio={callAudio}
      conversation={conversation}
      hrefs={{
        ...getHrefs({ conversation, from, fromMock }),
        ...resultLinks({ conversation, from }),
      }}
      openMock={(mockId) => router.replace(`/mock/${mockId}`)}
    />
  );
}
