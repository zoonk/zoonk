import { type getClasses } from "@zoonk/core/schools/classes/get-classes";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { ClassCircle } from "../look/class-circle";

/** Past so many, a school's grades narrow its classes first, so nobody reads sixty circles to find one. */
const MOST_CLASSES = 20;

export type Classes = Extract<Awaited<ReturnType<typeof getClasses>>, { data: unknown }>["data"];

/** The class a list is about: the one asked for, or the school's first. */
export function pickClass({ data, id }: { data: Classes; id: string | undefined }) {
  return data.classes.find((one) => one.id === id) ?? data.classes[0] ?? null;
}

/** A school's classes as circles, to look at the people of one at a time. */
export async function ClassRow({
  data: { classes, grades, languages },
  path,
  pickedId,
}: {
  data: Classes;
  path: "/people/families" | "/people/students";
  pickedId: string;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  if (classes.length < 2) {
    return null;
  }

  const picked = classes.find(({ id }) => id === pickedId);

  const byGrade = grades.flatMap(({ key, name }) => {
    const own = classes.filter(({ gradeKeys }) => gradeKeys[0] === key);
    return own[0] ? [{ first: own[0], key, name, own }] : [];
  });

  const isNarrowed = classes.length > MOST_CLASSES && byGrade.length > 1;
  const grade = byGrade.find(({ key }) => key === picked?.gradeKeys[0]) ?? byGrade[0];
  const shown = isNarrowed && grade ? grade.own : classes;

  return (
    <div className="flex flex-col gap-4">
      {isNarrowed && (
        <PageTabs label={t("Grade levels")}>
          {byGrade.map(({ first, key, name }) => (
            <PageTab current={key === grade?.key} href={`${path}?class=${first.id}`} key={key}>
              {readName({ language, languages, name })}
            </PageTab>
          ))}
        </PageTabs>
      )}
      <nav
        aria-label={t({
          description: "The groups of students a school teaches.",
          message: "Classes",
        })}
        className="-mx-(--page-gutter) scrollbar-none overflow-x-auto px-(--page-gutter) py-1"
      >
        <ul className="flex w-max gap-3 lg:w-auto lg:flex-wrap">
          {shown.map(({ id, name }) => (
            <li key={id}>
              <LearnLink
                aria-current={id === pickedId ? "page" : undefined}
                className="focus-visible:ring-ring/50 press block rounded-full outline-none focus-visible:ring-[3px]"
                href={`${path}?class=${id}`}
              >
                <ClassCircle name={name} size={52} state={id === pickedId ? "picked" : "plain"} />
              </LearnLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
