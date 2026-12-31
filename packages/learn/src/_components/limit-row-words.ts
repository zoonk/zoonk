"use client";

import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { OPENING_DATE } from "../_utils/opening-day";
import { isRollingCap, receivedAtOf, useOpeningDay } from "./comes-back-words";
import { type HelpLimit } from "./help-limit-notice";

/**
 * When a used-up cap comes back, in a few words for a limit's row ("Back tomorrow", "Back on Dec
 * 27"), with nothing once it's back, for a guest or for a cap that never comes back.
 */
export function useComesBackDay(limit: HelpLimit): string | undefined {
  const t = useExtracted("limits");
  const formatDate = useFormatIsoDate();

  const opensOn = useOpeningDay(
    isRollingCap(limit) ? limit.availableAt : null,
    receivedAtOf(limit),
  );

  if (limit.status !== "limitReached" || limit.tier === "guest" || limit.period === "total") {
    return undefined;
  }

  const tomorrow = t({
    description:
      "On a row that shows something the learner uses ran out, such as their free lessons: it comes back tomorrow. Beside what ran out, with no sentence around it.",
    message: "Back tomorrow",
  });

  if (!isRollingCap(limit) || opensOn === "tomorrow") {
    return tomorrow;
  }

  if (!opensOn || opensOn === "open") {
    return undefined;
  }

  if (opensOn === "today") {
    return t({
      description:
        "On a row that shows something the learner uses ran out, such as their free lessons: it comes back later the same day. Beside what ran out, with no sentence around it.",
      message: "Back later today",
    });
  }

  return t({
    description:
      "On a row that shows something the learner uses ran out, such as their free lessons: the day it comes back, such as “Dec 27”. Beside what ran out, with no sentence around it.",
    message: "Back on {date}",
    values: { date: formatDate(opensOn, "row", OPENING_DATE) },
  });
}

export function useLeftWords() {
  const t = useExtracted();

  return (left: number): string =>
    t({
      description:
        "On a row of lessons, beside their cells: how many the learner has left, as in “2 left”.",
      message: "{count, plural, one {# left} other {# left}}",
      values: { count: left },
    });
}

export function useLimitLabels() {
  const t = useExtracted("limits");

  return {
    callTime: t({
      description:
        "[quota-label] On a row that shows the learner's time for voice calls ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Call time",
    }),
    explanations: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Explanations",
    }),
    freeLessons: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Free lessons",
    }),
    limit: t({
      description:
        "On a row that shows the learner used up something for now, where the row can't name what: beside the day more comes back.",
      message: "Limit reached",
    }),
    maps: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "New maps",
    }),
    messages: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Messages",
    }),
    newLessons: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "New lessons",
    }),
    questions: t({
      description:
        "[question-label] On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Questions",
    }),
    runs: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Code runs",
    }),
    uploads: t({
      description:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back.",
      message: "Uploads",
    }),
  };
}
