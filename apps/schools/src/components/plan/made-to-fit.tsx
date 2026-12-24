import { getPiecePath } from "@/lib/school-paths";
import { getItemStanding } from "@zoonk/core/schools/library/get-item-standing";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type PlanClass } from "@zoonk/core/schools/teaching/see-plan";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { FaceStack } from "../class/face";

/** More names than this are read as a list, not as people. */
const MOST_NAMED = 3;

type Students = Awaited<ReturnType<typeof getItemStanding>>["behind"];

/** The few it's for: their faces, their names, and how many more. */
async function Named({
  children,
  students,
}: {
  /** What's different for them. */
  children: React.ReactNode;
  students: Students;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const named = students.slice(0, MOST_NAMED);
  const more = students.length - named.length;

  const names = [
    ...named.map(({ name }) => name.short),
    ...(more > 0 ? [t("{count, plural, one {# more} other {# more}}", { count: more })] : []),
  ];

  return (
    <>
      <FaceStack
        people={named.map(({ name, personId }) => ({ initials: name.initials, key: personId }))}
      />
      <ListRowContent>
        <ListRowTitle>{new Intl.ListFormat(locale).format(names)}</ListRowTitle>
        {children}
      </ListRowContent>
    </>
  );
}

/**
 * The same class for who needs less in the way, who is done early and who reads another language at home. Their
 * names come from the class's own work, and never from a guess: with none, it only says what to do.
 */
export async function MadeToFit({
  page: { content, item, otherLanguages, shared },
  schoolClass: { classSubjectId, students: classSize, taughtItemIds },
}: {
  page: PlanPage;
  schoolClass: PlanClass;
}) {
  if (!content || !shared) {
    return null;
  }

  const [t, locale, { behind, languages }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getItemStanding({ classSubjectId, itemId: item.id, taughtItemIds }),
  ]);

  const inOwnLanguage = languages.flatMap(({ language, students }) => {
    const plan = otherLanguages.find((other) => other.language === language);
    return plan ? [{ ...plan, students }] : [];
  });

  // When it's most of the class, it's how the class goes, and nobody's name.
  const isForSome = behind.length > 0 && behind.length * 2 < classSize;

  const hard = (
    <ListRowDescription className="leading-5" lang={shared.language}>
      {content.plan.behind}
    </ListRowDescription>
  );

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "What to change in a class for some of its students.",
          message: "Made to fit",
        })}
      </PageSectionTitle>
      <ListGroup>
        <ListRow>
          {isForSome ? (
            <Named students={behind}>{hard}</Named>
          ) : (
            <ListRowContent>
              <ListRowTitle>{t("If it’s hard")}</ListRowTitle>
              {hard}
            </ListRowContent>
          )}
        </ListRow>
        <ListRow>
          <ListRowContent>
            <ListRowTitle>
              {t({ description: "Students who finish before the others.", message: "Done early" })}
            </ListRowTitle>
            <ListRowDescription className="leading-5" lang={shared.language}>
              {content.plan.ahead}
            </ListRowDescription>
          </ListRowContent>
        </ListRow>
        {inOwnLanguage.map(({ language, planId, students }) => (
          <ListRowLink
            href={getPiecePath({
              itemId: item.id,
              piece: "sheet",
              planId,
              subjectId: classSubjectId,
            })}
            key={language}
          >
            <Named students={students}>
              <ListRowDescription>
                {new Intl.DisplayNames(locale, { type: "language" }).of(language)}
              </ListRowDescription>
            </Named>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
