import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import { useExtracted } from "next-intl";

type Asked = Pick<ProblemSummary, "people" | "tickets">;

export function countAsks({ people, tickets }: Asked): number {
  return people + tickets;
}

/** How often a problem came up: people who brought it, support tickets about it, or both. */
export function useAskedLabel({ people, tickets }: Asked): string {
  const t = useExtracted();

  if (tickets === 0) {
    return t("{people, plural, =0 {# people} one {# person} other {# people}}", { people });
  }

  if (people === 0) {
    return t("{tickets, plural, one {# ticket} other {# tickets}}", { tickets });
  }

  return t("{count, plural, one {# person or ticket} other {# people and tickets}}", {
    count: people + tickets,
  });
}
