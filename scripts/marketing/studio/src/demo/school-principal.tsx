import { ClassesToday } from "@/components/today/classes-today";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { SchoolApp, SchoolRoot } from "./school-app";
import { TODAY, getCast, toId } from "./school-data";
import { PrincipalWaits } from "./school-principal-waits";

/** Each class with how many it has, and who's away by their place in the cast. */
const CLASSES = [
  { away: [], name: "6A", of: 26 },
  { away: [3, 11], name: "6B", of: 27 },
  { away: [7], name: "7A", of: 25 },
  { away: null, name: "7C", of: 24 },
  { away: [5], name: "8A", of: 28 },
  { away: [], name: "8B", of: 26 },
] as const;

const AT = `${TODAY}T09:30:00.000Z`;

/** The one thing to do first, then what else waits, then who's here, class by class. */
export async function PrincipalToday() {
  const [t, language] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);
  const { principal, students, teacher } = getCast(language);
  const said = CLASSES.flatMap(({ away, of }) => (away ? [{ here: of - away.length, of }] : []));

  return (
    <SchoolApp at="/today" who="principal">
      <SchoolRoot person={{ name: principal }} who="principal" title={t("Today")}>
        <PrincipalWaits />
        <ClassesToday
          day={{
            asOf: AT,
            came: {
              here: said.reduce((sum, { here }) => sum + here, 0),
              of: said.reduce((sum, { of }) => sum + of, 0),
            },
            classes: CLASSES.map(({ away, name, of }, index) => ({
              came: away && { here: of - away.length, of },
              id: toId(index + 1),
              missing: (away ?? []).map((student) => ({
                id: toId(student),
                name: students[student] ?? "",
              })),
              name,
              untaken: away ? [] : [{ lateAt: AT, slot: 1, teacher }],
            })),
            day: TODAY,
            today: TODAY,
          }}
          mayTake
        />
      </SchoolRoot>
    </SchoolApp>
  );
}
