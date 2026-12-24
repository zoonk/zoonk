"use client";

import { answerLateAttendanceAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type LateAttendance } from "@zoonk/core/schools/attendance/late-attendance";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** What a phone sent after its person's last day: who was away, and whether it's kept. */
export function LateAttendanceList({
  schoolId,
  sent,
}: {
  schoolId: string;
  sent: readonly LateAttendance[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDay = useFormatIsoDate();
  const names = new Intl.ListFormat(locale);

  const { change, pending } = useChange({
    alreadyAnswered: t("Somebody already answered this one"),
    changed: t("Somebody else took this attendance already. You can throw this one away."),
    noClasses: t("That class didn’t meet that day. You can throw this one away."),
    notInClass: t("This can’t be kept anymore. You can throw it away."),
    planEnded: t("This can’t be kept anymore. You can throw it away."),
    yearClosed: t("That school year is closed. You can throw this one away."),
  });

  const answer = (id: string, isKept: boolean) =>
    change(() => answerLateAttendanceAction({ id, schoolId }, isKept));

  if (sent.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("Nothing came late")}</p>;
  }

  return (
    <ListGroup>
      {sent.map(({ away, by, className, day, id, late }) => (
        <ListRow className="flex-wrap items-center gap-y-3" key={id}>
          <ListRowContent>
            <ListRowTitle>{[className, formatDay(day, "sentence")].join(" · ")}</ListRowTitle>
            {away.length > 0 && (
              <p className="text-sm">
                {t({
                  description: "Students who weren't at school on a day, by name.",
                  message: "Away: {names}",
                  values: { names: names.format(away) },
                })}
              </p>
            )}
            {late.length > 0 && (
              <p className="text-sm">
                {t({
                  description: "Students who arrived late on a day, by name.",
                  message: "Late: {names}",
                  values: { names: names.format(late) },
                })}
              </p>
            )}
            {away.length + late.length === 0 && <p className="text-sm">{t("Everyone was here")}</p>}
            <ListRowDescription>{by}</ListRowDescription>
          </ListRowContent>
          <span className="flex gap-2">
            <Button
              disabled={pending}
              onClick={() => answer(id, false)}
              size="lg"
              variant="outline"
            >
              {t("Throw it away")}
            </Button>
            <Button disabled={pending} onClick={() => answer(id, true)} size="lg">
              {t("Keep it")}
            </Button>
          </span>
        </ListRow>
      ))}
    </ListGroup>
  );
}
