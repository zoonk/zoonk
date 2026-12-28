"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

const SHOWN = 5;

/** The newest first. Somebody who missed many has the rest one press away. */
export function DaysMissed({
  days,
}: {
  days: readonly { date: string; state: "away" | "late" }[];
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const [showsAll, setShowsAll] = useState(false);
  const newest = days.toReversed();
  const shown = showsAll ? newest : newest.slice(0, SHOWN);

  if (days.length === 0) {
    return (
      <p className="flex items-center gap-2.5 text-sm">
        <DoneMark className="size-4" />
        {t({
          description: "On a student's page, when they came every day of this term, and on time.",
          message: "Here every day",
        })}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <ListGroup className="w-full">
        {shown.map(({ date, state }) => (
          <ListRow className="items-center" key={date}>
            <ListRowContent>
              <ListRowTitle>{formatDate(date, "row", { weekday: true })}</ListRowTitle>
            </ListRowContent>
            <span className="text-muted-foreground text-sm">
              {state === "away"
                ? t({
                    description: "Beside a day: a student didn't come to school then.",
                    message: "Was away",
                  })
                : t("Came in late")}
            </span>
          </ListRow>
        ))}
      </ListGroup>
      {newest.length > shown.length && (
        <Button edge="start" onClick={() => setShowsAll(true)} size="sm" variant="ghost">
          {t({
            description: "Shows every day a student missed. {count} is how many.",
            message: "Show all {count, number}",
            values: { count: newest.length },
          })}
        </Button>
      )}
    </div>
  );
}
