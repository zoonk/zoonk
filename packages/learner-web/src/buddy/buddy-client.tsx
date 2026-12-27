"use client";

import {
  type BuddyConversations,
  type LessonQuestionResource,
} from "@zoonk/core/lesson-questions/contract";
import {
  type BuddyHrefs,
  BuddyScreen,
  type BuddyStatusView,
  type TutorSituation,
  useBuddyTutor,
} from "@zoonk/learn/buddies/buddy-screen";
import { TutorConversation } from "@zoonk/player/questions/tutor-conversation";
import { BUDDY_QUESTION_PARAM } from "@zoonk/utils/typed-words-params";
import { SITE_URL } from "@zoonk/utils/url";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { useRouter } from "../i18n/navigation";
import { useReportTabMissions } from "../lib/learn/tab-missions-provider";
import { useTutorConfig } from "../lib/learn/tutor-config";
import { useTutorAppLinks } from "../lib/learn/use-tutor-app-links";
import { useTutorCardActions } from "../lib/learn/use-tutor-cards";
import { saveBuddyAction } from "../settings/appearance-actions";
import { useBuddyPages } from "./buddy-pages";
import { useBuddyConversations } from "./use-buddy-conversations";

const HREFS: BuddyHrefs = {
  collection: "/collection",
  energy: "/energy",
  memory: "/settings/about-you",
};

/** The buddy belongs to the whole account, so from a company's site its own pages are on zoonk.com. */
const ACCOUNT_HREFS: BuddyHrefs = {
  collection: `${SITE_URL}${HREFS.collection}`,
  energy: `${SITE_URL}${HREFS.energy}`,
  memory: `${SITE_URL}${HREFS.memory}`,
};

type ThreadPage = ReturnType<ReturnType<typeof useBuddyPages>["readOf"]>;

type ConversationState = { asking: boolean; busy: boolean; id: string; populated: boolean };

const NOTHING_ASKED: NonNullable<ThreadPage> = { hasMore: false, nextCursor: null, questions: [] };

/** The address hands its question over once, so Back to it later doesn't bring a sent one again. */
function dropBroughtQuestion() {
  const url = new URL(globalThis.location.href);
  url.searchParams.delete(BUDDY_QUESTION_PARAM);
  globalThis.history.replaceState(null, "", url);
}

/** A question from search (`?ask=`) waits in the composer: only the learner's own send asks it. */
function BuddyConversation({
  canAsk,
  conversationId,
  goalId,
  onQuestionRejected,
  onQuestionSaved,
  onConversationState,
  thread,
}: {
  canAsk: boolean;
  conversationId: string;
  goalId: string;
  onConversationState: (value: ConversationState) => void;
  onQuestionRejected: (rejected: { conversationId: string }) => void;
  onQuestionSaved: (saved: { conversationId: string; question: LessonQuestionResource }) => void;
  thread: ThreadPage;
}) {
  const content = useBuddyTutor();
  const router = useRouter();
  const appLinks = useTutorAppLinks();

  const tutor = useTutorConfig({ appLinks, buddy: null, canAsk });

  const question = useSearchParams().get(BUDDY_QUESTION_PARAM) ?? undefined;

  // The composer's own effect, a child's, has already taken the question.
  useEffect(() => {
    if (question) {
      dropBroughtQuestion();
    }
  }, [question]);

  return (
    <TutorConversation
      conversationId={conversationId}
      draft={question}
      goalId={goalId}
      onConversationState={onConversationState}
      onMissionMoment={() => router.refresh()}
      onQuestionRejected={onQuestionRejected}
      onQuestionSaved={onQuestionSaved}
      thread={thread}
      tutor={tutor}
      {...content}
    />
  );
}

export function BuddyClient({
  canAsk,
  conversations,
  goalId,
  readAt,
  situation,
  status,
  viewerId,
}: {
  canAsk: boolean;
  /** Null for a guest, who can't ask and so has none. */
  conversations: BuddyConversations | null;
  goalId: string;
  readAt: number;
  situation: TutorSituation;
  status: BuddyStatusView;
  viewerId: string;
}) {
  const router = useRouter();
  const { company } = useLearnerSite();
  const { decide, tools } = useTutorCardActions(goalId);

  const pages = useBuddyPages(null);

  const [conversation, setConversation] = useState<ConversationState>();

  const { list, noteConversation, open, questionRejected, questionSaved, remove } =
    useBuddyConversations({
      goalId,
      isOfAnotherGoal: pages.isOfAnotherGoal,
      read: conversations,
      readAt,
    });

  const reportConversation = (state: ConversationState) => {
    setConversation(state);
    noteConversation(state);
  };

  useReportTabMissions({
    day: status.today && { goalId: status.today.goalId, localDate: status.today.localDate },
    missions: status.today?.missions ?? null,
    readAt,
    userId: viewerId,
  });

  return (
    <BuddyScreen
      actions={{
        decidePlanChange: decide,
        deletion:
          canAsk && conversation?.id === open.id && conversation.populated && remove
            ? { disabled: conversation.busy, id: open.id, remove }
            : undefined,
        saveBuddy: async (buddy) => {
          const saved = await saveBuddyAction(buddy);

          if (saved) {
            router.refresh();
          }

          return saved;
        },
        tools,
      }}
      conversations={list}
      hrefs={company ? ACCOUNT_HREFS : HREFS}
      situation={situation}
      status={status}
    >
      <BuddyConversation
        canAsk={canAsk}
        conversationId={open.id}
        goalId={goalId}
        onConversationState={reportConversation}
        onQuestionRejected={questionRejected}
        onQuestionSaved={questionSaved}
        thread={open.blank ? NOTHING_ASKED : pages.readOf(open.id)}
      />
    </BuddyScreen>
  );
}
