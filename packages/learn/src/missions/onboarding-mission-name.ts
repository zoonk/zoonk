import { type OnboardingMissionKey } from "@zoonk/core/onboarding-missions/catalog";
import { useExtracted } from "next-intl";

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
        return t({
          description: "[language-subject] Languages to learn, as a subject.",
          message: "Languages",
        });
      case "exams":
        return t("Exams");
      case "firstSteps":
        return t("First steps");
      default:
        return mission satisfies never;
    }
  };
}
