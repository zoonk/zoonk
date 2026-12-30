import { type AskedProblem } from "@zoonk/core/brands/problems/list-brand-problems";
import { useExtracted, useFormatter } from "next-intl";
import { toRoughCount } from "./rough-count";

type Asked = Pick<AskedProblem, "asks" | "tickets">;

export function countAsks({ asks, tickets }: Asked): number {
  return asks + tickets;
}

/** What visitors sent in the same words is exact; an AI grouped the tickets. */
function toShownCount(asked: Asked): { isRough: boolean; shown: number } {
  const count = countAsks(asked);
  return asked.tickets === 0 ? { isRough: false, shown: count } : toRoughCount(count);
}

/** How often something was asked, in a row, where there's room for a number alone. */
export function useAskedNumber(): (asked: Asked) => string {
  const format = useFormatter();

  return (asked) => {
    const { isRough, shown } = toShownCount(asked);
    return isRough ? `~${format.number(shown)}` : format.number(shown);
  };
}

/** How often something was asked: from the page, in support tickets, or both. */
export function useAskedLabel(asked: Asked): string {
  const t = useExtracted();
  const { isRough, shown: count } = toShownCount(asked);

  if (asked.asks === 0) {
    return isRough
      ? t("about {count, plural, one {# ticket} other {# tickets}}", { count })
      : t("{count, plural, one {# ticket} other {# tickets}}", { count });
  }

  return isRough
    ? t("asked about {count, plural, one {# time} other {# times}}", { count })
    : t("asked {count, plural, one {# time} other {# times}}", { count });
}
