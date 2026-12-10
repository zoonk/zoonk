"use client";

import { useExtracted } from "next-intl";
import { type AudienceMove } from "./change-names";

/** A switch the app offered says what it came from in the same sentence as what it does. */
export function useAudienceText() {
  const t = useExtracted();

  return function audienceText({ after, cause }: AudienceMove): string {
    const practitioner = after === "practitioner";

    if (cause === "background") {
      return practitioner
        ? t({
            description:
              "Offered after the learner said they work in the goal's field: what switching to lessons for someone in the field does",
            message:
              "From what you told us about your work, your next lessons will use the field's terms and cases. Finished lessons stay done.",
          })
        : t({
            description:
              "Offered after the learner said they're new to the goal's field: what switching to lessons for someone new to it does",
            message:
              "From what you told us about your work, your next lessons will explain the field's terms as they come up. Finished lessons stay done.",
          });
    }

    if (cause === "goDeeper" && practitioner) {
      return t({
        description:
          "Offered after the learner asked the tutor to go deeper several times: what switching to lessons for someone in the goal's field does",
        message:
          "You asked to go deeper a few times, so your next lessons will use the field's terms and cases. Finished lessons stay done.",
      });
    }

    if (cause === "hardLessons" && !practitioner) {
      return t({
        description:
          "Offered after the learner's first lessons went hard: what switching to lessons for someone new to the goal's field does",
        message:
          "Your first lessons were hard, so the next ones will explain the field's terms as they come up. Finished lessons stay done.",
      });
    }

    return practitioner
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
