"use client";

import { useExtracted } from "next-intl";
import { isRollingCap, useComesBackLine } from "./comes-back-words";
import { type HelpLimit, type LimitWords } from "./help-limit-notice";
import { useSlowDownWords } from "./slow-down-words";

/** `label` is what's limited in a word or two, on the limit's row; `rollingLabel` where a monthly cap is called something else. */
export type CapTitles = {
  day: string;
  guest: string;
  label?: string;
  rolling: string;
  rollingLabel?: string;
  /** Said when a company that pays for it has no room, which the learner didn't use up. */
  waits?: string;
};

/**
 * Every cap reads the same way: what ran out as the title and when more comes back as the line. A
 * guest's title stands alone; a refusal that isn't a cap says what to do.
 */
export function useCapWords(limit: HelpLimit, titles: CapTitles): LimitWords {
  const t = useExtracted();
  const comesBack = useComesBackLine(limit, titles.label !== undefined);
  const slowDown = useSlowDownWords(limit.status === "slowDown" ? limit : null);

  if (limit.status === "slowDown") {
    return slowDown ?? {};
  }

  if (limit.status === "signUpRequired") {
    return { title: t("This needs a free account") };
  }

  if (limit.tier === "guest") {
    return { title: titles.guest };
  }

  if (comesBack.opened) {
    return { line: comesBack.line, opened: true };
  }

  if (isRollingCap(limit) && limit.tier === "plus") {
    return {
      ...comesBack,
      label: titles.label,
      title: titles.waits ?? t("This is paused for now"),
    };
  }

  return {
    ...comesBack,
    label: isRollingCap(limit) ? (titles.rollingLabel ?? titles.label) : titles.label,
    title: isRollingCap(limit) ? titles.rolling : titles.day,
  };
}
