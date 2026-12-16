"use client";

import {
  applyGoalContentCountryAction,
  applyGoalCountryAction,
} from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import { answerPlanChangeAction } from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { applyHomeCountryAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { useFrameLearner } from "@/components/learner/learner-seed-provider";
import { getCourseHref } from "@/data/courses/course-href";
import { useRouter } from "@/i18n/navigation";
import { getChooseFocusHref } from "@/lib/focus-test/focus-test-href";
import { useSendGoal } from "@/lib/goals/use-send-goal";
import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { getLearnerGeneration, mergeLearnerSummary } from "@/lib/learner/learner-store";
import { MOCK_ENTRY_HREFS } from "@/lib/mocks/mock-entry-hrefs";
import { useStartTestOut } from "@/lib/test-out/use-start-test-out";
import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import {
  type TutorCardActions,
  type TutorCards,
  getTutorCards,
} from "@zoonk/learn/conversation/tutor-cards";
import { useMemo } from "react";
import { useTutorAppLinks } from "./use-tutor-app-links";

const TOOL_HREFS: TutorCardActions["tools"]["hrefs"] = {
  chooseFocus: getChooseFocusHref,
  chooseMock: MOCK_ENTRY_HREFS.choose,
  course: ({ brandSlug, slug }) => getCourseHref({ brandSlug, courseSlug: slug }),
  logbook: "/logbook",
  memory: "/settings/memory",
  mistakes: "/mistakes",
  pronunciation: "/pronunciation",
  stats: "/stats",
  subject: (key) => `/plan/${key}`,
};

export function useTutorCardActions(goalId: string): TutorCardActions {
  const router = useRouter();
  const startTestOut = useStartTestOut();
  const startConversation = useOpenLanguageConversation();
  const sendGoal = useSendGoal();
  const learner = useFrameLearner();
  const summary = learner.status === "ready" ? learner.summary : null;
  const goals = summary?.goals ?? null;
  const homeCountry = summary?.homeCountry ?? null;

  return useMemo(() => {
    const apply = async (save: () => Promise<LearnerSummary | null>) => {
      const generation = getLearnerGeneration();
      const savedSummary = await save();
      mergeLearnerSummary({ generation, summary: savedSummary });

      if (savedSummary) {
        router.refresh();
      }

      return savedSummary !== null;
    };

    return {
      decide: async (answer) => {
        const answered = await answerPlanChangeAction(goalId, answer);

        // A change still proposed (its numbers moved, so it asks again) changed nothing to redraw,
        // and a refresh would hold the card's buttons until the page had drawn again.
        if (answered && answered.status !== "proposed") {
          router.refresh();
        }

        return answered;
      },
      tools: {
        getGoalContentCountry: (id) =>
          goals?.find((goal) => goal.id === id)?.contentCountry?.code ?? null,
        getGoalRegion: (id) => goals?.find((goal) => goal.id === id)?.targetRegion ?? null,
        getHomeCountry: () => homeCountry,
        hrefs: TOOL_HREFS,
        sendGoal,
        setGoalContentCountry: ({ country, goalId: id }) =>
          apply(() => applyGoalContentCountryAction(id, country)),
        setGoalRegion: ({ goalId: id, region }) => apply(() => applyGoalCountryAction(id, region)),
        setHomeCountry: (country) => apply(() => applyHomeCountryAction(country)),
        startConversation: ({ chapterId, goalId: callGoalId, minutes }) =>
          startConversation({ chapterId, goalId: callGoalId, kind: "practice", minutes }),
        startTestOut: ({ chapterId, goalId: testGoalId }) =>
          startTestOut({ goalId: testGoalId, scope: { chapterId } }),
      },
    };
  }, [goalId, goals, homeCountry, router, sendGoal, startConversation, startTestOut]);
}

export type MainTutorCards = TutorCards & { appLinks: ReturnType<typeof useTutorAppLinks> };

/** The lesson player isn't a learn screen, so each card brings main's learn links and analytics with it. */
export function useTutorCards(goalId: string | null, lessonId?: string): MainTutorCards | null {
  const actions = useTutorCardActions(goalId ?? "");
  const appLinks = useTutorAppLinks();

  return useMemo(() => {
    if (!goalId) {
      return null;
    }

    const cards = getTutorCards({ ...actions, lessonId });

    return {
      appLinks,
      renderPlanChange: (input) => (
        <MainLearnProvider>{cards.renderPlanChange(input)}</MainLearnProvider>
      ),
      renderToolOffer: (offer) => (
        <MainLearnProvider>{cards.renderToolOffer(offer)}</MainLearnProvider>
      ),
    };
  }, [actions, appLinks, goalId, lessonId]);
}
