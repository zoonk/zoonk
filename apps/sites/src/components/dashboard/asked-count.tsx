import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import { useExtracted } from "next-intl";
import { toRoughCount } from "./rough-count";

type Asked = Pick<ProblemSummary, "people" | "tickets">;

export function countAsks({ people, tickets }: Asked): number {
  return people + tickets;
}

/** How often a problem came up: people who brought it, support tickets about it, or both. */
export function useAskedLabel({ people, tickets }: Asked): string {
  const t = useExtracted();
  const { isRough, shown: count } = toRoughCount(people + tickets);

  if (tickets === 0) {
    return isRough
      ? t("about {count, plural, one {# person} other {# people}}", { count })
      : t("{count, plural, =0 {# people} one {# person} other {# people}}", { count });
  }

  if (people === 0) {
    return isRough
      ? t("about {count, plural, one {# ticket} other {# tickets}}", { count })
      : t("{count, plural, one {# ticket} other {# tickets}}", { count });
  }

  return isRough
    ? t("about {count, plural, one {# person or ticket} other {# people and tickets}}", { count })
    : t("{count, plural, one {# person or ticket} other {# people and tickets}}", { count });
}
