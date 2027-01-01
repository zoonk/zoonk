"use client";

import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";

/** Under the name of somebody the company listed who never came. The menu sends it now, or again. */
export function InvitedLine({
  invitation: { isSent, on },
}: {
  /** `on` is null for one that leaves right now. */
  invitation: { isSent: boolean; on: Date | null };
}) {
  const t = useExtracted();
  const toLeavesAt = useLeavesAt();
  const formatDate = useFormatIsoDate();

  const words = () => {
    if (!on) {
      return t("Their invitation is on its way");
    }

    return isSent
      ? t({
          description:
            "On the page of somebody who never logged in. {day} is a date, such as January 5.",
          message: "Invited on {day}",
          values: { day: formatDate(toIsoDay(on), "sentence") },
        })
      : t({
          description:
            "On the page of somebody new. {when} is “Monday at 9:00 AM” or “today at 9:00 AM”, with any word your language needs before a day.",
          message: "Their invitation leaves {when}",
          values: { when: toLeavesAt(on) },
        });
  };

  return <p className="text-muted-foreground text-sm">{words()}</p>;
}
