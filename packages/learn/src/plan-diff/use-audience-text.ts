"use client";

import { useExtracted } from "next-intl";
import { type AudienceMove } from "./change-names";

/** What switching whom the lessons are written for does. */
export function useAudienceText() {
  const t = useExtracted();

  return function audienceText({ after }: AudienceMove): string {
    return after === "practitioner"
      ? t({
          description: "What switching to lessons for someone who works in the goal's field does",
          message:
            "Your next lessons will use the field's terms and cases. Finished lessons stay done.",
        })
      : t({
          description: "What switching to lessons for someone new to the goal's field does",
          message:
            "Your next lessons will explain the field's terms as they come up. Finished lessons stay done.",
        });
  };
}
