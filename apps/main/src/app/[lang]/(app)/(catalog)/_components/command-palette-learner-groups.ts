"use client";

import { switchGoal } from "@/app/[lang]/(app)/(learn)/_components/switch-goal";
import { useStatsPages } from "@/app/[lang]/(app)/(stats)/_components/stats-pages";
import { getMenu } from "@/lib/menu";
import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { useStopTitle } from "@zoonk/learn/_components/stop-copy";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { type LearnBuddy, useBuddyName } from "@zoonk/learn/buddies/use-buddy-name";
import { useChallengeWinsLabel } from "@zoonk/learn/collection/use-challenge-wins-label";
import { useExtracted } from "next-intl";
import {
  type PaletteGroup,
  type PaletteItem,
  createAskPaletteItem,
  createContinuePaletteItem,
  createExplanationPaletteItem,
  createGoalPaletteItem,
  createNavigationPaletteItem,
} from "./command-palette-items";

/** Until the learner is read the buddy is `null`: its row waits for its name, as its tab does. */
export type LearnerPalette = {
  activeGoalId: string | null;
  buddy: LearnBuddy | null;
  canAskBuddy: boolean;
  explanations: { id: string; title: string }[];
  goals: { displayName: string; id: string; kind: string; title: string }[];
  next: LearnerSummary["next"];
  /** Resolves to whether the goal is now the active one. */
  onSwitchGoal: (goalId: string) => Promise<boolean>;
  places: LearnerSummary["places"];
  /** The learner the palette was drawn for, so a start made for someone who left does nothing. */
  userId: string | null;
};

/** For a browser whose session hint says it holds a session, before its learner is read: never a visitor's way in. */
export const UNREAD_LEARNER_PALETTE: LearnerPalette = {
  activeGoalId: null,
  buddy: null,
  canAskBuddy: false,
  explanations: [],
  goals: [],
  next: null,
  onSwitchGoal: switchGoal,
  places: {
    certificates: false,
    completedLessons: false,
    exam: false,
    mindMaps: false,
    readyMistakes: 0,
    savedLessons: false,
    speaking: false,
  },
  userId: null,
};

function isPaletteItem(item: PaletteItem | false | null): item is PaletteItem {
  return Boolean(item);
}

/** The active goal's next stop by its own name, as Today's tile names it. */
function useContinueItem(learner: LearnerPalette | undefined): PaletteItem | null {
  const stopTitle = useStopTitle();
  const formatDuration = useFormatDuration();
  const next = learner?.next;
  const goalId = learner?.activeGoalId;

  if (!next || !goalId) {
    return null;
  }

  return createContinuePaletteItem({
    goalId,
    label: stopTitle(next),
    meta: next.minutes ? formatDuration(next.minutes) : undefined,
    setId: next.setId,
    stopKey: next.key,
  });
}

/** The sidebar's statistics pages, which a phone has no room for: search finds each page by name. */
function useStatsPaletteItems({ searching }: { searching: boolean }): PaletteItem[] {
  const pages = useStatsPages();

  if (!searching) {
    return [];
  }

  return pages.map((page) =>
    createNavigationPaletteItem({ id: page.menu, label: page.label, menu: getMenu(page.menu) }),
  );
}

/** The lessons the learner chose to keep, then the ones they finished, as the sidebar lists them. */
function useLessonListItems(learner: LearnerPalette | undefined): PaletteItem[] {
  const t = useExtracted();
  const { places } = learner ?? UNREAD_LEARNER_PALETTE;

  return [
    places.savedLessons &&
      createNavigationPaletteItem({
        id: "saved-lessons",
        label: t("Saved lessons"),
        menu: getMenu("savedLessons"),
      }),
    places.completedLessons &&
      createNavigationPaletteItem({
        id: "completed-lessons",
        label: t("Completed lessons"),
        menu: getMenu("completedLessons"),
      }),
  ].filter((item) => isPaletteItem(item));
}

export function useLearnerPaletteGroups({
  learner,
  searching,
}: {
  learner?: LearnerPalette;
  searching: boolean;
}): PaletteGroup[] | null {
  const t = useExtracted();
  const continueItem = useContinueItem(learner);
  const buddy = useBuddyName(learner?.buddy ?? null);
  const statsPages = useStatsPaletteItems({ searching });
  const lessonLists = useLessonListItems(learner);
  const winsLabel = useChallengeWinsLabel();

  if (!learner) {
    return null;
  }

  const { places } = learner;

  /** The goal switcher falls back to the first goal when none is saved as active yet. */
  const activeGoalId = learner.activeGoalId ?? learner.goals[0]?.id;

  const actions = [
    continueItem,
    places.exam &&
      createNavigationPaletteItem({
        chip: t({
          description:
            "The sizes of mock exam the learner can take: the whole exam, or one part of it such as one subject.",
          message: "whole exam or one part",
        }),
        id: "mock",
        label: t("Take a mock exam"),
        menu: getMenu("mock"),
      }),
    places.readyMistakes > 0 &&
      createNavigationPaletteItem({
        count: places.readyMistakes,
        id: "practice-mistakes",
        label: t("Practice your mistakes"),
        menu: getMenu("mistakesPractice"),
      }),
    !searching &&
      learner.canAskBuddy &&
      createAskPaletteItem({ label: t("Ask {buddy}…", { buddy }), question: "" }),
    searching &&
      createNavigationPaletteItem({
        id: "start",
        label: t("Start a new goal"),
        menu: getMenu("start"),
      }),
  ].filter((item) => isPaletteItem(item));

  const goTo = [
    createNavigationPaletteItem({ id: "today", label: t("Today"), menu: getMenu("today") }),
    createNavigationPaletteItem({ id: "journey", label: t("Plan"), menu: getMenu("journey") }),
    learner.buddy &&
      createNavigationPaletteItem({
        buddy: learner.buddy,
        id: "buddy",
        keywords: t("Buddy"),
        label: buddy,
        menu: getMenu("buddy"),
      }),
    learner.buddy &&
      createNavigationPaletteItem({
        id: "collection",
        keywords: [
          t("Glasses"),
          winsLabel,
          t({
            description:
              "Words people type to find the Collection in the search, never shown. Add the words people use in this language.",
            message: "badges, trophy, medal",
          }),
        ].join(" "),
        label: t("Collection"),
        menu: getMenu("collection"),
      }),
    createNavigationPaletteItem({
      count: places.readyMistakes,
      id: "mistakes",
      label: t("Mistakes notebook"),
      menu: getMenu("mistakes"),
    }),
    ...lessonLists,
    createNavigationPaletteItem({
      id: "certificates",
      label: t("Certificates"),
      menu: getMenu("certificates"),
    }),
    places.exam &&
      createNavigationPaletteItem({ id: "exam", label: t("Your exam"), menu: getMenu("exam") }),
    places.speaking &&
      createNavigationPaletteItem({
        id: "speaking",
        label: t("Speaking"),
        menu: getMenu("speaking"),
      }),
    places.mindMaps &&
      createNavigationPaletteItem({
        id: "mind-maps",
        label: t("Mind maps"),
        menu: getMenu("mindMaps"),
      }),
    createNavigationPaletteItem({
      id: "logbook",
      label: t("Weekly summary"),
      menu: getMenu("logbook"),
    }),
    createNavigationPaletteItem({ id: "stats", label: t("Statistics"), menu: getMenu("stats") }),
    ...statsPages,
    searching &&
      createNavigationPaletteItem({
        id: "courses",
        label: t("Explore courses"),
        menu: getMenu("courses"),
      }),
  ].filter((item) => isPaletteItem(item));

  const otherGoals = learner.goals
    .filter((goal) => goal.id !== activeGoalId)
    .map((goal) =>
      createGoalPaletteItem({
        goalId: goal.id,
        keywords: goal.title,
        label: t("Switch to {goal}", { goal: goal.displayName }),
      }),
    );

  const explanations = searching
    ? learner.explanations.map(({ id, title }) =>
        createExplanationPaletteItem({ goalId: id, title }),
      )
    : [];

  return [
    { id: "actions", items: actions, label: t("Actions") },
    { id: "pages", items: goTo, label: t("Go to") },
    { id: "goals", items: otherGoals, label: t("Your goals") },
    { id: "explanations", items: explanations, label: t("Quick explanations") },
  ];
}
