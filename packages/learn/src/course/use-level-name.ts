"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type PlanCourseLevel } from "@zoonk/core/plans/plan-course-contract";
import { useExtracted } from "next-intl";

type CourseLevel = PlanCourseLevel["level"];

/** Named as the course's page names it: a course for professionals starts from its field's essentials. */
export function useLevelName() {
  const t = useExtracted();

  return (level: CourseLevel, audience: CertificateFacts["audience"]): string => {
    switch (level) {
      case "overview":
        return t("Overview");
      case "beginner":
        return audience === "practitioner"
          ? t({
              description:
                "Name of the first level of a course written for people who work in its field, such as doctors, where Beginner would read wrong",
              message: "Essentials",
            })
          : t("Beginner");
      case "intermediate":
        return t("Intermediate");
      case "advanced":
        return t("Advanced");
      default:
        return t("Overview");
    }
  };
}
