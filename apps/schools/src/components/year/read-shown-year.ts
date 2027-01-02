import "server-only";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolYear, getSchoolYears } from "@zoonk/core/schools/years/get-years";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { toYearView } from "./to-year-view";

type Search = Pick<PageProps<"/[lang]/settings/year">, "searchParams">;

/** The year the address asks for, or the one the school is in. Null before it has any. */
export async function readShownYear({ schoolId, searchParams }: Search & { schoolId: string }) {
  const [language, { year: asked }, answer] = await Promise.all([
    getAppLocale(),
    searchParams,
    getSchoolYears({ schoolId }),
  ]);

  const { currentId, years } = readyOrMissing(answer);
  const shown = years.find(({ id }) => id === asked) ?? years.find(({ id }) => id === currentId);

  if (!shown) {
    return null;
  }

  const year = readyOrMissing(await getSchoolYear({ language, yearId: shown.id }));
  return { year: toYearView({ language, year }), years };
}
