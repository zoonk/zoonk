"use client";

import { answerLateChangesAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type LateChange } from "@zoonk/core/schools/late/late-changes";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { getKindPicture } from "../look/kind-stickers";
import { Pager } from "../look/pager";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";

const CIRCLE_SIZE = "clamp(6.5rem, 12vw, 9rem)";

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

/** What a phone sent after its person's last day, one at a time: what it says, and whether it's kept. */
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
  const [at, setAt] = useState(0);
  const gone = t("This can’t be kept anymore. You can throw it away.");

  const { change, pending } = useChange({
    alreadyAnswered: t("Somebody already answered this one"),
    changed: t("Somebody else took this attendance already. You can throw this one away."),
    noClasses: t("That class didn’t meet that day. You can throw this one away."),
    notInClass: gone,
    otherQuestions: gone,
    otherRoom: gone,
    otherSheet: gone,
    otherTest: gone,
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

  const groups = toRows(sent);
  const group = groups[at % Math.max(groups.length, 1)];

  if (!group) {
    return (
      <CoverShelf>
        <SchoolCover picture={getKindPicture("nothing")} title={t("Nothing came late")} />
      </CoverShelf>
    );
  }

  const [first] = group;

  const answer = (isKept: boolean) =>
    change(() => answerLateChangesAction({ ids: group.map(({ id }) => id), isKept, schoolId }));

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <>
            <Button
              className={ON_COVER_CLASS}
              disabled={pending}
              onClick={() => answer(false)}
              size="lg"
              variant="outline"
            >
              {t("Throw it away")}
            </Button>
            <Button
              className={ON_COVER_CLASS}
              disabled={pending}
              onClick={() => answer(true)}
              size="lg"
              variant="outline"
            >
              {t("Keep it")}
            </Button>
          </>
        }
        art={<ClassCircle isNamed name={first.className} size={CIRCLE_SIZE} />}
        chip={
          <Pager
            current={(at % groups.length) + 1}
            of={groups.length}
            open={{ onClick: () => setAt(at + 1) }}
          />
        }
        line={
          <>
            <FactSegments
              facts={[first.className, whatIs(first), formatDay(first.day, "sentence")]}
            />
            {say(group).map((line) => (
              <span className="text-foreground mt-1 block" key={line}>
                {line}
              </span>
            ))}
          </>
        }
        title={t({
          description:
            "Asks whoever runs a school about what a teacher's phone sent after they stopped working with the class. {name} is that teacher.",
          message: "Keep what {name} sent?",
          values: { name: first.by },
        })}
      />
    </CoverShelf>
  );
}
