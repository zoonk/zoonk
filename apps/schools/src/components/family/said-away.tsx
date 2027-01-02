"use client";

import { takeBackAbsenceAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type SaidAwayDays } from "@zoonk/core/schools/absences/said-away";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDate, formatIsoDateRange } from "@zoonk/utils/date-format";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The days a child won't come or comes later, until they pass or somebody takes them back. */
export function SaidAway({
  days,
  personId,
  today,
}: {
  days: SaidAwayDays;
  personId: string;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();

  const later = t({
    description: "A family said their child comes later.",
    message: "Coming later",
  });

  return (
    <ListGroup>
      {days.map(({ canTakeBack, comesLater, endsOn, startsOn }) => (
        <ListRow className="items-center" key={startsOn}>
          <ListRowIcon>
            <CheckIcon aria-hidden="true" className="text-success" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {startsOn === endsOn
                ? formatIsoDate({ isoDate: startsOn, locale, today, weekday: true })
                : formatIsoDateRange({ end: endsOn, locale, start: startsOn, today })}
            </ListRowTitle>
            <ListRowDescription>{comesLater ? later : t("Won’t be at school")}</ListRowDescription>
          </ListRowContent>
          {canTakeBack && (
            <ListRowTrailing>
              <Button
                disabled={pending}
                onClick={() => change(() => takeBackAbsenceAction({ endsOn, personId, startsOn }))}
                size="sm"
                variant="ghost"
              >
                {t("Undo")}
              </Button>
            </ListRowTrailing>
          )}
        </ListRow>
      ))}
    </ListGroup>
  );
}
