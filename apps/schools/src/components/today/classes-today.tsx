"use client";

import { getClassPath, getRollPath, getStudentPath } from "@/lib/school-paths";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { ListRow, ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { UserXIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Need } from "../app/need";
import { CameToday } from "./came-today";
import { DayList } from "./day-list";
import { useNow } from "./use-now";

const LINK_CLASS =
  "focus-visible:ring-ring/50 hit-area relative rounded-md outline-none hover:underline focus-visible:ring-[3px]";

type ClassDay = SchoolDay["classes"][number];

/** Who's away, by name, each a way to their own page. */
function Missing({ students }: { students: ClassDay["missing"] }) {
  const t = useExtracted();

  return (
    <span className="flex items-start gap-2 text-sm">
      <UserXIcon aria-hidden="true" className="text-muted-foreground mt-0.75 size-3.5 shrink-0" />
      <span className="sr-only">
        {t({ description: "Students who aren't at school today.", message: "Not here" })}
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {students.map(({ id, name }) => (
          <LearnLink className={LINK_CLASS} href={getStudentPath(id)} key={id}>
            {name}
          </LearnLink>
        ))}
      </span>
    </span>
  );
}

function ClassRow({
  day,
  late,
  mayTake,
  schoolClass: { came, id, missing, name, untaken },
}: {
  day: string;
  /** Its times nobody took and that are late already. */
  late: ClassDay["untaken"];
  mayTake: boolean;
  schoolClass: ClassDay;
}) {
  const t = useExtracted();
  const teachers = [...new Set(late.flatMap(({ teacher }) => teacher ?? []))];
  const slot = (late[0] ?? untaken[0])?.slot;

  return (
    <ListRow>
      <ListRowContent className="gap-1">
        <ListRowTitle>
          <LearnLink
            className={LINK_CLASS}
            href={mayTake ? getRollPath({ classId: id, day, slot }) : getClassPath(id)}
          >
            {name}
          </LearnLink>
        </ListRowTitle>
        {missing.length > 0 && <Missing students={missing} />}
        {late.length > 0 && <Need>{[t("Attendance not taken"), ...teachers].join(" · ")}</Need>}
      </ListRowContent>
      {came && <CameToday came={came} />}
    </ListRow>
  );
}

/**
 * A school's day by class: who's away and who hasn't said. On a day without classes it's the last one there was, so
 * whoever leads a school never opens a blank page.
 */
export function ClassesToday({
  day: { asOf, came, classes, day, today },
  mayTake,
}: {
  day: SchoolDay;
  /** Whether they may also take a class's attendance, or put it right. */
  mayTake: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const now = useNow(asOf);

  if (!day || classes.length === 0) {
    return null;
  }

  // Before every class says, how many came is of a part nobody can see from the number.
  const isComplete = classes.every((one) => one.came !== null);

  const date = (
    <span className="inline-block first-letter:uppercase">
      {formatIsoDate({ isoDate: day, locale, role: "sentence", today, weekday: true })}
    </span>
  );

  return (
    <PageSection className="gap-5">
      {came && isComplete ? (
        <h2 className="flex flex-col gap-1">
          <BigQuantity className="text-2xl">
            {t({
              description: "How many students are at school today, of how many were expected.",
              message: "{here, number} of {of, number}",
              values: came,
            })}
          </BigQuantity>
          <span className="text-muted-foreground text-sm">{date}</span>
        </h2>
      ) : (
        <h2 className="text-base font-semibold">{date}</h2>
      )}
      <DayList
        rows={classes.map((one) => {
          const late = one.untaken.filter(({ lateAt }) => Date.parse(lateAt) <= now);

          return {
            children: <ClassRow day={day} late={late} mayTake={mayTake} schoolClass={one} />,
            hasNeed: late.length > 0,
            key: one.id,
            name: [one.name, ...one.missing.map(({ name }) => name)].join(" "),
          };
        })}
        words={{
          find: t("Find a class or a student"),
          needs: (count) =>
            t({
              description: "Shows only the classes whose attendance nobody took.",
              message:
                "{count, plural, one {# class without attendance} other {# classes without attendance}}",
              values: { count },
            }),
          nothing: t("Nobody by that name"),
          placeholder: t("Class or student"),
        }}
      />
    </PageSection>
  );
}
