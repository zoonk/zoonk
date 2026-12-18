"use client";

import {
  type OnboardingMissionKey,
  type OnboardingStepKey,
} from "@zoonk/core/onboarding-missions/catalog";
import { type StepBlocker } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import {
  BookmarkIcon,
  BrainIcon,
  ClipboardCheckIcon,
  DumbbellIcon,
  FileUpIcon,
  GaugeIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  MapIcon,
  MessageCircleQuestionIcon,
  MicIcon,
  NetworkIcon,
  NotebookPenIcon,
  PenLineIcon,
  PhoneIcon,
  PlayIcon,
  RotateCcwIcon,
  ScanSearchIcon,
  SlidersHorizontalIcon,
  SwordsIcon,
  TargetIcon,
  ZapIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type LearnBuddy, useBuddyName } from "../buddies/use-buddy-name";

export const STEP_ICON: Readonly<Record<OnboardingStepKey, LucideIcon>> = {
  askBuddy: MessageCircleQuestionIcon,
  call: PhoneIcon,
  challenge: SwordsIcon,
  chapterTest: ClipboardCheckIcon,
  courseGoal: BrainIcon,
  editPlan: PenLineIcon,
  essay: NotebookPenIcon,
  examGoal: GraduationCapIcon,
  explain: ZapIcon,
  focus: ScanSearchIcon,
  goal: TargetIcon,
  languageGoal: LanguagesIcon,
  lesson: PlayIcon,
  levelTest: GaugeIcon,
  mindMap: NetworkIcon,
  mistakes: RotateCcwIcon,
  mock: ClipboardCheckIcon,
  pathPractice: DumbbellIcon,
  personalize: SlidersHorizontalIcon,
  placement: GaugeIcon,
  plan: MapIcon,
  pronunciation: MicIcon,
  review: RotateCcwIcon,
  saveLesson: BookmarkIcon,
  upload: FileUpIcon,
};

export function useMissionName(): (mission: OnboardingMissionKey) => string {
  const t = useExtracted();

  return (mission) => {
    switch (mission) {
      case "studyTools":
        return t("Study tools");
      case "practice":
        return t({
          description: "[mission] Onboarding mission's name: practice, review and the Trickster.",
          id: "practiceMission",
          message: "Practice",
        });
      case "courses":
        return t("Courses");
      case "languages":
        return t("Languages");
      case "exams":
        return t("Exams");
      case "firstSteps":
        return t("First steps");
      default:
        return mission satisfies never;
    }
  };
}

/** Each step as something to do, in a few words a newcomer knows. */
export function useStepName(buddy: LearnBuddy | null): (step: OnboardingStepKey) => string {
  const t = useExtracted();
  const buddyName = useBuddyName(buddy);

  const names: Record<OnboardingStepKey, string> = {
    askBuddy: t("Ask {buddy} a question", { buddy: buddyName }),
    call: t("Have a conversation"),
    challenge: t("Face the Trickster"),
    chapterTest: t("Take a chapter test"),
    courseGoal: t("Start a course"),
    editPlan: t("Change your plan"),
    essay: t("Write an essay"),
    examGoal: t("Prepare for an exam"),
    explain: t("Get a quick explanation"),
    focus: t("Choose a focus"),
    goal: t("Set a goal"),
    languageGoal: t("Start a language"),
    lesson: t("Finish a lesson"),
    levelTest: t("Check your language level"),
    mindMap: t("Make a mind map"),
    mistakes: t("Revisit your mistakes"),
    mock: t("Take a mock exam"),
    pathPractice: t("Practice what you learned"),
    personalize: t({
      description:
        "[mission-step] The step of the first mission that asks the optional questions shaping the plan.",
      id: "personalizeStep",
      message: "Personalize",
    }),
    placement: t("Check your level"),
    plan: t("See your plan"),
    pronunciation: t("Practice pronunciation"),
    review: t("Review"),
    saveLesson: t("Save a lesson"),
    upload: t("Add your own material"),
  };

  return (step) => names[step];
}

/** What a step that needs a goal waits for: one of its mission's kind, or any goal. */
function useNeededGoalWords(): (mission: OnboardingMissionKey) => string {
  const t = useExtracted();

  return (mission) => {
    switch (mission) {
      case "courses":
        return t("Start a course first");
      case "languages":
        return t("Start a language first");
      case "exams":
        return t("Start an exam first");
      case "firstSteps":
      case "practice":
      case "studyTools":
        return t("Set a goal first");
      default:
        return mission satisfies never;
    }
  };
}

/** Why a step can't be done now, in a few words. */
export function useBlockedWords(): (blocker: StepBlocker, mission: OnboardingMissionKey) => string {
  const t = useExtracted();
  const neededGoal = useNeededGoalWords();

  return (blocker, mission) => {
    switch (blocker) {
      case "account":
        return t("With an account");
      case "goal":
        return neededGoal(mission);
      case "notYet":
        return t("After a few lessons");
      default:
        return blocker satisfies never;
    }
  };
}
