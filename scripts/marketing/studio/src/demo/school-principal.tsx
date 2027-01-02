import { LeaderDay } from "@/components/today/leaders/leader-day";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { SchoolApp, SchoolRoot } from "./school-app";
import { TODAY, getCast, toId } from "./school-data";
import { getPrincipalWaits } from "./school-principal-waits";

/** Each class with how many it has, and who's away by their place in the cast. */
const CLASSES = [
  { away: [], name: "6A", of: 26, unexplained: 0 },
  { away: [3, 11], name: "6B", of: 27, unexplained: 0 },
  { away: [7], name: "7A", of: 25, unexplained: 1 },
  { away: null, name: "7C", of: 24, unexplained: 0 },
  { away: [5], name: "8A", of: 28, unexplained: 0 },
  { away: [], name: "8B", of: 26, unexplained: 0 },
] as const;

const AT = `${TODAY}T09:30:00.000Z`;

/** The child nobody has heard from first, then what else waits, then every class. */
export async function PrincipalToday() {
  const [t, language] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);
  const { look, principal, students, teacher } = getCast(language);
  const said = CLASSES.flatMap(({ away, of }) => (away ? [{ here: of - away.length, of }] : []));

  return (
    <SchoolApp at="/today" who="principal">
      <SchoolRoot hidesTitleOnPhone person={{ name: principal }} who="principal" title={t("Today")}>
        <div className="flex flex-col gap-10">
          <LeaderDay
            {...getPrincipalWaits({ look, students })}
            asOf={AT}
            day={{
              asOf: AT,
              came: {
                here: said.reduce((sum, { here }) => sum + here, 0),
                of: said.reduce((sum, { of }) => sum + of, 0),
              },
              classes: CLASSES.map(({ away, name, of, unexplained }, index) => ({
                came: away && { here: of - away.length, of },
                id: toId(index + 1),
                missing: (away ?? []).map((student) => ({
                  id: toId(student),
                  name: students[student] ?? "",
                })),
                name,
                unexplained,
                untaken: away ? [] : [{ lateAt: AT, slot: 1, teacher }],
              })),
              day: TODAY,
              today: TODAY,
            }}
            hasFamilies
            mayTake
          />
        </div>
      </SchoolRoot>
    </SchoolApp>
  );
}
