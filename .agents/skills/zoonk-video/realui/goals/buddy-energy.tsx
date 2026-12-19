import { getEarnedGlasses } from "@repo/packages/core/src/milestones/milestone-rules.ts";
import {
  BuddyScreen,
  type BuddyStatusView,
  useBuddyTutor,
} from "@repo/packages/learn/src/buddies/buddy-screen.tsx";
import { type TutorToolActions } from "@repo/packages/learn/src/conversation/tutor-tool-offer.tsx";
import { TutorConversation } from "@repo/packages/player/src/questions/tutor-conversation.tsx";
import { calculateBeltLevel, getBeltStartBrainPower } from "@repo/packages/utils/src/belt-level.ts";
import {
  getBuddyEnergyState,
  getBuddyStage,
  getNextBuddyStage,
} from "@repo/packages/utils/src/buddy.ts";
// The Buddy tab: header with the Energy chip, the buddy and the tutor conversation.
import { Link, actions } from "../learn/common";
import { DEFAULT_BP, type Lang, story } from "../story";
import { AppFrame } from "./shell";

/** The belt, stage and next growth the app derives in packages/core/src/milestones/get-buddy-status.ts. */
export function buddyGrowth(bp: number) {
  const belt = calculateBeltLevel(bp);
  const next = getNextBuddyStage(belt.color);

  return {
    belt: { ...belt, totalBrainPower: bp },
    nextStage: next && {
      ...next,
      brainPowerToGo: Math.max(0, getBeltStartBrainPower(next.belt) - bp),
    },
    stage: getBuddyStage(belt.color),
  };
}

export function buddyStatus({
  bp = DEFAULT_BP,
  energy,
  lang,
  studied,
}: {
  bp?: number;
  energy: number | null;
  lang: Lang;
  studied: boolean;
}): BuddyStatusView {
  const missions: BuddyStatusView["goalMissions"] = [
    { done: studied ? 1 : 0, kind: "somethingNew", status: studied ? "done" : "todo", total: 1 },
    { done: 0, kind: "review", status: "todo", total: 1 },
    { done: 0, kind: "practice", status: "todo", total: 1 },
  ];

  return {
    ...buddyGrowth(bp),
    goalMissions: missions,
    buddy: { glasses: "round", kind: "zu", name: story[lang].buddyName, picked: true },
    energy: {
      current: energy,
      state: getBuddyEnergyState(energy, { studiedToday: studied }),
      studiedToday: studied,
    },
    // The round pair everyone starts with, plus each pair these counts earn; one stage's fight won.
    collection: {
      pairs:
        1 +
        getEarnedGlasses({ capsulesOpened: 12, daysStudied: 4, finalStages: 0, stages: 1 }).length,
      wins: 1,
    },
    thisWeek: { fixes: 3, newIdeas: 6, reviews: 4 },
    today: { goalId: "exam", localDate: "2026-11-03", missions },
  };
}

export function tabMissions(status: BuddyStatusView) {
  const missions = status.today?.missions ?? [];
  return {
    done: missions.filter((mission) => mission.status === "done").length,
    total: missions.length,
  };
}

export function tabBuddy(status: BuddyStatusView) {
  return {
    beltColor: status.belt.color,
    energy: status.energy.current,
    glasses: status.buddy.glasses,
    kind: status.buddy.kind,
    name: status.buddy.name,
    studiedToday: status.energy.studiedToday,
  };
}

const EMPTY_THREAD = { hasMore: false, nextCursor: null, questions: [] };

const TUTOR = {
  buddy: null,
  canAsk: true,
  connection: { apiUrl: "http://localhost:9", getHeaders: async () => ({}) },
  navigation: { linkComponent: Link, loginHref: "/login", subscriptionHref: "/subscription" },
};

const CONVERSATION_ID = "5d3e8a1c-2b4f-4e6a-9c7d-1f0a2b3c4d5e";

/** A learner who hasn't asked yet: a blank conversation, and no list to open. */
const NO_CONVERSATIONS = {
  conversationHref: (id: string) => `/buddy/${id}`,
  conversations: [],
  more: null,
  newHref: "/buddy/new",
  openId: null,
};

function Conversation() {
  const content = useBuddyTutor();
  return (
    <TutorConversation
      conversationId={CONVERSATION_ID}
      goalId="exam"
      thread={EMPTY_THREAD}
      tutor={TUTOR}
      {...content}
    />
  );
}

export function BuddyTab({ lang, q }: { lang: Lang; q: URLSearchParams }) {
  const energyParam = q.get("energy");
  const energy = energyParam === "none" ? null : Number(energyParam ?? 82);
  const studied = (q.get("studied") ?? "1") === "1";
  const bp = Number(q.get("bp") ?? DEFAULT_BP);
  const status = buddyStatus({ bp, energy, lang, studied });

  return (
    <AppFrame
      buddy={tabBuddy(status)}
      goal="exam"
      lang={lang}
      missions={tabMissions(status)}
      tab="buddy"
    >
      <BuddyScreen
        actions={{
          decidePlanChange: async () => null,
          saveBuddy: async () => true,
          tools: actions<TutorToolActions>({}),
        }}
        conversations={NO_CONVERSATIONS}
        hrefs={{
          collection: "/collection",
          energy: "/energy",
          logbook: "/logbook",
          memory: "/settings/memory",
        }}
        situation={{ hasMistake: true, hasToday: true }}
        status={status}
      >
        <Conversation />
      </BuddyScreen>
    </AppFrame>
  );
}
