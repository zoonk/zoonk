"use client";

import { takeBackAbsenceAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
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

/** The days a family said their child won't come, until they pass or the family takes them back. */
export function SaidAway({
  child: {
    id,
    saidAway,
    today: { day: today },
  },
}: {
  child: FamilyChild;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();

  return (
    <ListGroup>
      {saidAway.map(({ canTakeBack, endsOn, startsOn }) => (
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
            <ListRowDescription>{t("The school knows")}</ListRowDescription>
          </ListRowContent>
          {canTakeBack && (
            <ListRowTrailing>
              <Button
                disabled={pending}
                onClick={() =>
                  change(() => takeBackAbsenceAction({ endsOn, personId: id, startsOn }))
                }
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
