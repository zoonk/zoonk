"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";

const SHOWN = 5;

/** The newest first, or that there are none. Somebody who missed many has the rest one press away. */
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
      <ListGroup>
        <PictureRow
          picture={getKindPicture("nothing")}
          title={t({
            description: "On a student's page, when they came every day of this term, and on time.",
            message: "Here every day",
          })}
        />
      </ListGroup>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <ListGroup className="w-full">
        {shown.map(({ date, state }) => (
          <PictureRow
            key={date}
            picture={getKindPicture(state === "away" ? "home" : "late")}
            title={formatDate(date, "row", { weekday: true })}
          >
            {state === "away"
              ? t({
                  description: "Beside a day: a student didn't come to school then.",
                  message: "Was away",
                })
              : t("Came in late")}
          </PictureRow>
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
