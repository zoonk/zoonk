import { getChooseFocusHref } from "@repo/apps/main/src/lib/focus-test/focus-test-href.ts";
import { callHref } from "@repo/apps/main/src/lib/language/call-href.ts";
import { type LessonQuestionResource } from "@repo/packages/core/src/lesson-questions/contract.ts";
// The buddy tab (/buddy) on a phone: Zu's conversation with "I already use spreadsheets every day at work",
// Zu's answer, and the real "Change to your plan" card (proposed, or applied with Undo).
import { type PlanChangeView } from "@repo/packages/core/src/plans/plan-view-contract.ts";
import {
  type BuddyConversationList,
  BuddyScreen,
  type BuddyStatusView,
  useBuddyTutor,
} from "@repo/packages/learn/src/buddies/buddy-screen.tsx";
import { type TutorToolActions } from "@repo/packages/learn/src/conversation/tutor-tool-offer.tsx";
import { type LessonTutorConfig } from "@repo/packages/player/src/lesson/tutor/lesson-tutor-context.ts";
import { TutorConversation } from "@repo/packages/player/src/questions/tutor-conversation.tsx";
import { useEffect, useMemo } from "react";
import { buddyGrowth } from "../goals/buddy-energy";
import { CAREER_GOAL_ID, S, TabShell, actions, type ViewProps } from "./common";

const TODAY_ISO = "2026-11-03";

const CONVERSATION_ID = "2c9d1a7e-7a0b-4f43-b0a8-8d7b5e7f9a11";

/** Zu's own words: the reply the tutor model writes before its proposal card. */
const REPLY = {
  en: "Then you don't need the spreadsheet basics. I can take the Spreadsheets lessons out of your plan, so you go straight to SQL. It changes only once you confirm it on the card below.",
  pt: "Então você não precisa do básico de planilhas. Posso tirar as aulas de Planilhas do seu plano, e você vai direto para SQL. Ele só muda quando você confirmar no cartão abaixo.",
} as const;

const BRAIN_POWER = 410;

const MISSIONS: BuddyStatusView["goalMissions"] = [
  { done: 1, kind: "somethingNew", status: "done", total: 1 },
  { done: 0, kind: "review", status: "todo", total: 1 },
  { done: 0, kind: "askBuddy", opens: { kind: "buddy" }, status: "todo", total: 1 },
];

function buddyStatus(): BuddyStatusView {
  return {
    goalMissions: MISSIONS,
    ...buddyGrowth(BRAIN_POWER),
    buddy: { glasses: "round", kind: "zu", name: null, picked: true },
    energy: { current: 72, state: "awake", studiedToday: false },
    // Two days in, nothing earned yet: the round pair everyone starts with.
    collection: { pairs: 1, wins: 0 },
    thisWeek: { fixes: 0, newIdeas: 6, reviews: 2 },
    today: { goalId: CAREER_GOAL_ID, localDate: TODAY_ISO, missions: MISSIONS },
  };
}

function planChange(lang: "en" | "pt", applied: boolean): PlanChangeView {
  const spreadsheets = S(lang).career.modules[1]!.name;

  return {
    canApply: true,
    canUndo: applied,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
    effect: { lessonsAdded: 0, lessonsRemoved: 14, topics: [spreadsheets] },
    examDocument: "notice",
    id: "6f1c2a4e-1b7d-4c55-9a51-3f0f2a9c7d10",
    kind: "edited",
    lessonsKnown: 0,
    officialDate: null,
    operations: [{ areas: [spreadsheets], kind: "skipAreas" }],
    quote: null,
    reason: null,
    source: "tutor",
    status: applied ? "applied" : "proposed",
  };
}

function question(lang: "en" | "pt", applied: boolean): LessonQuestionResource {
  const at = new Date(Date.now() - 60_000).toISOString();

  return {
    answer: REPLY[lang],
    context: { kind: "plan" },
    createdAt: at,
    id: "0b6f8f62-5f0e-4f8e-8f7a-6a3f0e1c2d34",
    planChange: planChange(lang, applied),
    question: S(lang).zuAsk,
    status: "completed",
    toolOffer: null,
    updatedAt: at,
  };
}

function Link({
  children,
  className,
  href,
}: {
  children: React.ReactNode;
  className?: string;
  href: string;
}) {
  return (
    <a className={className} href={href} onClick={(event) => event.preventDefault()}>
      {children}
    </a>
  );
}

const TUTOR: LessonTutorConfig = {
  buddy: null,
  canAsk: true,
  connection: { apiUrl: `${location.origin}/__no-api/`, getHeaders: async () => ({}) },
  navigation: { linkComponent: Link, loginHref: "/login", subscriptionHref: "/subscription" },
};

function Conversation({ lang, applied }: { lang: "en" | "pt"; applied: boolean }) {
  const content = useBuddyTutor();

  const thread = useMemo(
    () => ({ hasMore: false, nextCursor: null, questions: [question(lang, applied)] }),
    [lang, applied],
  );

  return (
    <TutorConversation
      conversationId={CONVERSATION_ID}
      goalId={CAREER_GOAL_ID}
      thread={thread}
      tutor={TUTOR}
      {...content}
    />
  );
}

/** The goal's one conversation, titled by its first question, as the list shows it. */
function conversationList(lang: "en" | "pt"): BuddyConversationList {
  return {
    conversationHref: (id) => `/buddy/${id}`,
    conversations: [
      { id: CONVERSATION_ID, lastAskedAt: question(lang, false).createdAt, title: S(lang).zuAsk },
    ],
    more: null,
    newHref: "/buddy/new",
    openId: CONVERSATION_ID,
  };
}

const noopHref = () => "#";

/**
 * On open the conversation follows its latest turn (useFollowLatest in tutor-conversation.tsx),
 * which here means the page's end; the lazy answer markdown lands after that effect, so redo it.
 * `scroll=top` keeps the unscrolled page instead.
 */
function useFollowLatestTurn(enabled: boolean) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const id = setInterval(() => window.scrollTo(0, document.documentElement.scrollHeight), 50);
    const stop = setTimeout(() => clearInterval(id), 3000);

    return () => {
      clearInterval(id);
      clearTimeout(stop);
    };
  }, [enabled]);
}

function ZuTab({ lang, q, state }: ViewProps) {
  const career = S(lang).career;
  const applied = state === "applied";
  const status = useMemo(buddyStatus, []);
  useFollowLatestTurn(q.get("scroll") !== "top");

  return (
    <TabShell
      buddy={{
        beltColor: "white",
        energy: 72,
        glasses: "round",
        kind: "zu",
        name: null,
        studiedToday: false,
      }}
      goal={{ daysLeft: null, displayName: career.title, id: CAREER_GOAL_ID, kind: "learn" }}
      missions={{ done: 1, total: 3 }}
      tab="buddy"
    >
      <BuddyScreen
        actions={{
          decidePlanChange: async ({ status: decided }) => ({
            ...planChange(lang, decided === "applied"),
            status: decided,
          }),
          saveBuddy: async () => true,
          tools: actions<TutorToolActions>({
            hrefs: {
              call: ({ chapterId, goalId }) =>
                callHref({ from: "buddy", source: { chapterId, goalId, kind: "practice" } }),
              chooseFocus: getChooseFocusHref,
              chooseMock: "#",
              course: noopHref,
              logbook: "/logbook",
              memory: "/settings/memory",
              mistakes: "/mistakes",
              pronunciation: "/pronunciation",
              stats: "/stats",
              subject: noopHref,
            },
          }),
        }}
        conversations={conversationList(lang)}
        hrefs={{
          collection: "/collection",
          energy: "/energy",
          logbook: "/logbook",
          memory: "/settings/memory",
        }}
        situation={{ hasMistake: false, hasToday: true }}
        status={status}
      >
        <Conversation applied={applied} lang={lang} />
      </BuddyScreen>
    </TabShell>
  );
}

export const views: Record<string, (p: ViewProps) => React.ReactNode> = { "zu-tab": ZuTab };
