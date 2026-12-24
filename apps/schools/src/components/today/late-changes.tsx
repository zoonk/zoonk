"use client";

import { answerLateChangesAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type LateChange } from "@zoonk/core/schools/late/late-changes";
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

/** A pile of one test's sheets is one thing to answer, and everything else is its own. */
function toRows(sent: readonly LateChange[]): (readonly [LateChange, ...LateChange[]])[] {
  const groups = Map.groupBy(sent, (one) =>
    one.kind === "sheet" ? [one.by, one.test.id, one.day].join(" ") : one.id,
  );

  return [...groups.values()].flatMap(([first, ...rest]) => (first ? [[first, ...rest]] : []));
}

function useSaid() {
  const t = useExtracted();
  const names = new Intl.ListFormat(useAppLocale());

  const countStudents = (students: readonly string[]) =>
    students.length === 1
      ? (students[0] ?? "")
      : t("{count, plural, one {# student} other {# students}}", { count: students.length });

  return ([first, ...rest]: readonly [LateChange, ...LateChange[]]): string[] => {
    if (first.kind === "room") {
      return [countStudents(first.students)];
    }

    if (first.kind === "sheet") {
      const all = [first, ...rest].flatMap((one) => (one.kind === "sheet" ? [one.student] : []));
      return [countStudents(all)];
    }

    const { away, late } = first;

    return away.length + late.length === 0
      ? [t("Everyone was here")]
      : [
          away.length > 0 &&
            t({
              description: "Students who weren't at school on a day, by name.",
              message: "Away: {names}",
              values: { names: names.format(away) },
            }),
          late.length > 0 &&
            t({
              description: "Students who arrived late on a day, by name.",
              message: "Late: {names}",
              values: { names: names.format(late) },
            }),
        ].filter((line) => line !== false);
  };
}

/** What a phone sent after its person's last day: what it says in one look, and whether it's kept. */
export function LateChangesList({
  schoolId,
  sent,
}: {
  schoolId: string;
  sent: readonly LateChange[];
}) {
  const t = useExtracted();
  const formatDay = useFormatIsoDate();
  const say = useSaid();
  const gone = t("This can’t be kept anymore. You can throw it away.");

  const { change, pending } = useChange({
    alreadyAnswered: t("Somebody already answered this one"),
    changed: t("Somebody else took this attendance already. You can throw this one away."),
    noClasses: t("That class didn’t meet that day. You can throw this one away."),
    notInClass: gone,
    otherQuestions: gone,
    otherRoom: gone,
    otherTest: gone,
    otherVersion: gone,
    planEnded: gone,
    yearClosed: t("That school year is closed. You can throw this one away."),
  });

  const whatIs = (one: LateChange) =>
    ({
      attendance: t("Attendance"),
      room: t({
        description: "Questions a teacher asked the whole class at once.",
        message: "Quick check",
      }),
      sheet: one.kind === "sheet" ? one.test.title : "",
    })[one.kind];

  if (sent.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("Nothing came late")}</p>;
  }

  return (
    <ListGroup>
      {toRows(sent).map((group) => {
        const [first] = group;
        const ids = group.map(({ id }) => id);

        const answer = (isKept: boolean) =>
          change(() => answerLateChangesAction({ ids, isKept, schoolId }));

        return (
          <ListRow className="flex-wrap items-center gap-y-3" key={first.id}>
            <ListRowContent className="basis-full sm:basis-0">
              <ListRowTitle>{[first.className, whatIs(first)].join(" · ")}</ListRowTitle>
              {say(group).map((line) => (
                <p className="text-sm" key={line}>
                  {line}
                </p>
              ))}
              <ListRowDescription>
                {[first.by, formatDay(first.day, "sentence")].join(" · ")}
              </ListRowDescription>
            </ListRowContent>
            <span className="flex gap-2">
              <Button disabled={pending} onClick={() => answer(false)} size="lg" variant="outline">
                {t("Throw it away")}
              </Button>
              <Button disabled={pending} onClick={() => answer(true)} size="lg">
                {t("Keep it")}
              </Button>
            </span>
          </ListRow>
        );
      })}
    </ListGroup>
  );
}
