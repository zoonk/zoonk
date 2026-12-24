import { SchoolPicture } from "@/components/today/school-picture";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { SchoolApp, SchoolRoot } from "./school-app";
import { TODAY, getCast } from "./school-data";
import { PrincipalWaits } from "./school-principal-waits";

const EVERYONE = 372;

const DAYS = [
  { day: "2027-03-02", here: 349 },
  { day: "2027-03-03", here: 357 },
  { day: "2027-03-04", here: 341 },
  { day: "2027-03-05", here: 333 },
  { day: "2027-03-08", here: 352 },
  { day: "2027-03-09", here: 361 },
  { day: "2027-03-10", here: 358 },
  { day: TODAY, here: 356 },
];

const CLASSES = 14;

/** The one thing to do first, then what else waits, then how many came. */
export async function PrincipalToday() {
  const [t, language] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);

  return (
    <SchoolApp at="/today" who="principal">
      <SchoolRoot person={{ name: getCast(language).principal }} title={t("Today")}>
        <PrincipalWaits />
        <SchoolPicture
          day={{
            asOf: `${TODAY}T09:30:00.000Z`,
            counted: CLASSES,
            days: DAYS.map((day) => ({ ...day, of: EVERYONE })),
            today: TODAY,
            untaken: [],
          }}
        />
      </SchoolRoot>
    </SchoolApp>
  );
}
