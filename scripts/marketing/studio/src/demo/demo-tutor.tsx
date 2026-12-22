"use client";

import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { getTutorCards } from "@zoonk/learn/conversation/tutor-cards";
import { useTutorConversationContent } from "@zoonk/learn/conversation/tutor-conversation-content";
import { AboutYouScreen } from "@zoonk/learn/profile-questions/about-you-screen";
import { PreviewLink } from "@zoonk/player/preview/preview-link";
import { TutorConversation } from "@zoonk/player/questions/tutor-conversation";
import { useMemo } from "react";
import { type DemoAboutYou, type DemoTutorStory } from "./demo-tutor-story";

export const DEMO_BUDDY: LearnBuddy = {
  beltColor: "white",
  energy: null,
  glasses: "round",
  kind: "zu",
  name: null,
};

const CONVERSATION_ID = "00000000-0000-4000-8000-0000000000c1";
const GOAL_ID = "00000000-0000-4000-8000-0000000000c2";
const ASKED_AT = "2026-11-18T18:30:00.000Z";

const nothing = () => Promise.resolve(null);

/** Nothing here changes anything: a card's buttons do nothing. */
const CARD_ACTIONS: Parameters<typeof getTutorCards>[0] = {
  decide: nothing,
  tools: {
    getGoalContentCountry: () => null,
    getGoalRegion: () => null,
    getHomeCountry: () => null,
    hrefs: {
      call: () => "#",
      chooseFocus: () => "#",
      chooseMock: "#",
      course: () => "#",
      memory: "#",
      mistakes: "#",
      pronunciation: "#",
      stats: "#",
      subject: () => "#",
    },
    sendGoal: () => null,
    setGoalContentCountry: () => Promise.resolve(false),
    setGoalRegion: () => Promise.resolve(false),
    setHomeCountry: () => Promise.resolve(false),

    startTestOut: () => Promise.resolve({ status: "failed" as const }),
  },
};

/**
 * The buddy's conversation with answers already given, as a learner with an account sees it on
 * their buddy page: their own box at the end, never a visitor's sign-up ask. Only the stills open it.
 */
export function DemoTutor({ tutor }: { tutor: DemoTutorStory }) {
  // The buddy page's own words for its box, so the scene shows what a learner sees there.
  const content = useTutorConversationContent({
    ...CARD_ACTIONS,
    buddy: DEMO_BUDDY,
    situation: { hasMistake: false, hasToday: false },
  });

  const thread = useMemo(
    () => ({
      hasMore: false,
      nextCursor: null,
      questions: tutor.turns.map((turn, index) => ({
        answer: turn.answer,
        context: { conversationId: CONVERSATION_ID, kind: "plan" as const },
        createdAt: ASKED_AT,
        figure: turn.figure ?? null,
        id: `00000000-0000-4000-8000-0000000000d${index}`,
        planChange: turn.planChange,
        question: turn.question,
        status: "completed" as const,
        teachingChange: turn.teachingChange ?? null,
        toolOffer: null,
        updatedAt: ASKED_AT,
      })),
    }),
    [tutor],
  );

  return (
    <div className="pt-2">
      <TutorConversation
        {...getTutorCards(CARD_ACTIONS)}
        composerLabel={content.composerLabel}
        conversationId={CONVERSATION_ID}
        goalId={GOAL_ID}
        greeting={tutor.greeting}
        identity={content.identity}
        placeholder={content.placeholder}
        suggestions={[]}
        thread={thread}
        tutor={{
          buddy: DEMO_BUDDY,
          canAsk: true,
          connection: { apiUrl: "", getHeaders: () => Promise.resolve({}) },
          navigation: {
            linkComponent: PreviewLink,
            loginHref: "/start",
            subscriptionHref: "/pricing",
          },
        }}
      />
    </div>
  );
}

const refuse = () => Promise.resolve(false);

const ABOUT_YOU_ACTIONS: React.ComponentProps<typeof AboutYouScreen>["actions"] = {
  addSaying: refuse,
  deleteFact: nothing,
  editSaying: refuse,
  removeSaying: refuse,
  setEnabled: refuse,
  undo: () => Promise.resolve("failed"),
  updateFact: refuse,
};

/** What the buddy knows about a learner, as their About you page lists it. */
export function DemoMemory({ aboutYou }: { aboutYou: DemoAboutYou }) {
  return (
    <div className="pt-2 pb-8">
      <AboutYouScreen {...aboutYou} actions={ABOUT_YOU_ACTIONS} sayings={[]} />
    </div>
  );
}
