import { GivenIcon } from "@/components/given/given-icon";
import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { MessageCircleIcon, UserCheckIcon } from "lucide-react";

const GIVEN = { do: "task", learn: "training", meet: "meeting", practice: "situation" } as const;

/** What kind of row it is. Before somebody's first day, meeting them is writing to them. */
export function MonthIcon({
  day,
  isRequired = false,
  kind,
}: Pick<ShownMonthItem, "day" | "kind"> & { isRequired?: boolean }) {
  if (kind === "say") {
    return <UserCheckIcon aria-hidden="true" />;
  }

  if (kind === "meet" && day === 0) {
    return <MessageCircleIcon aria-hidden="true" />;
  }

  return <GivenIcon isRequired={isRequired} kind={GIVEN[kind]} />;
}
