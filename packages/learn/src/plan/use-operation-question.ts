"use client";

import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useTopicNames } from "../plan-diff/change-names";
import { useAudienceSwitchWords } from "./audience-words";
import { useActivityNames, useAreaNames, useBalancedPractice } from "./use-operation-names";

function useAreaQuestion() {
  const t = useExtracted();
  const areaNames = useAreaNames();
  const topicNames = useTopicNames();

  return function areaQuestion(operation: PathOperation): string | null {
    if (operation.kind === "addSkills") {
      return t({
        description:
          "Asks whether to add topics to the learner's plan. {topics} lists their names, which are often actions themselves, such as “Memorize An-Nahl”, so they stay after the colon rather than inside the sentence.",
        message: "Add to your plan: {topics}?",
        values: { topics: topicNames(operation.skills.map((skill) => skill.name)) },
      });
    }

    if (!("areas" in operation)) {
      return null;
    }

    const subjects = areaNames(operation);

    switch (operation.kind) {
      case "focusAreas":
        return operation.areas.length > 0
          ? t("Focus on {subjects}?", { subjects })
          : t("Remove your focus?");
      case "reduceAreas":
        return t("Study {subjects} later?", { subjects });
      case "skipAreas":
        return t("Take {subjects} out of your plan?", { subjects });
      case "restoreAreas":
        return t("Add {subjects} back to your plan?", { subjects });
      case "setAreaStart":
        return operation.start === "pastBasics"
          ? t("Skip the basics of {subjects}?", { subjects })
          : t("Start {subjects} from the basics?", { subjects });
      default:
        return operation satisfies never;
    }
  };
}

function useDateQuestion() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return function dateQuestion(operation: PathOperation): string | null {
    if (operation.kind === "setTargetDate" || operation.kind === "setNoticeDate") {
      return (
        operation.targetDate &&
        t("Set your exam date to {date}?", { date: formatDate(operation.targetDate, "sentence") })
      );
    }

    if (operation.kind === "setFullCourse") {
      return operation.fullCourse
        ? t("Keep studying after the exam?")
        : t("End your plan at the exam?");
    }

    return null;
  };
}

function useDifficultyQuestion() {
  const balanced = useBalancedPractice();
  const t = useExtracted();

  return function difficultyQuestion(operation: PathOperation): string | null {
    if (operation.kind === "setPracticeBias") {
      if (operation.bias === "balanced") {
        return balanced;
      }

      return operation.bias === "morePractice" ? t("More practice?") : t("More explanation?");
    }

    if (operation.kind !== "setDifficultyBias") {
      return null;
    }

    if (operation.bias === "harder") {
      return t("Harder lessons?");
    }

    return operation.bias === "easier" ? t("Easier lessons?") : t("Back to the usual difficulty?");
  };
}

function useLessonsQuestion() {
  const t = useExtracted();
  const activityNames = useActivityNames();
  const audienceWords = useAudienceSwitchWords();

  return function lessonsQuestion(operation: PathOperation): string | null {
    if (operation.kind === "skipActivities" || operation.kind === "restoreActivities") {
      const activities = activityNames(operation);

      return operation.kind === "skipActivities"
        ? t("Take {activities} out of your lessons?", { activities })
        : t("Bring {activities} back to your lessons?", { activities });
    }

    if (operation.kind === "setBaseChoices") {
      return t("Change your prerequisites?");
    }

    if (operation.kind === "setAim") {
      return t("Study up to {level}?", { level: operation.aim });
    }

    if (operation.kind === "setAudience") {
      return audienceWords.question(operation.audience);
    }

    if (operation.kind === "setLanguageFocus") {
      return operation.focus === "conversation"
        ? t({
            description:
              "Asks whether a language plan should practice speaking with people most, with short calls and practice said out loud.",
            message: "Practice conversation most?",
          })
        : t({
            description:
              "Asks whether a language plan should practice every skill (reading, listening, writing, speaking) evenly.",
            message: "Practice reading, listening, writing and speaking evenly?",
          });
    }

    if (operation.kind === "setExtras") {
      return operation.skillIds.length > 0
        ? t("Study exam strategy too?")
        : t("Take exam strategy out of your plan?");
    }

    return null;
  };
}

/** A change nobody applied yet is a question; null when the operation has no question of its own. */
export function useOperationQuestion() {
  const areaQuestion = useAreaQuestion();
  const dateQuestion = useDateQuestion();
  const difficultyQuestion = useDifficultyQuestion();
  const lessonsQuestion = useLessonsQuestion();

  return function operationQuestion(operation: PathOperation): string | null {
    return (
      areaQuestion(operation) ??
      dateQuestion(operation) ??
      difficultyQuestion(operation) ??
      lessonsQuestion(operation)
    );
  };
}
