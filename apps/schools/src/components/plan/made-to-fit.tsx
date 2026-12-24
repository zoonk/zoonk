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

type Students = Awaited<ReturnType<typeof getItemStanding>>["behind"];

function Faces({ students }: { students: Students }) {
  return (
    <FaceStack
      people={students.map(({ name, personId }) => ({ initials: name.initials, key: personId }))}
    />
  );
}

function nameAll({ locale, students }: { locale: string; students: Students }): string {
  return new Intl.ListFormat(locale).format(students.map(({ name }) => name.short));
}

/**
 * The same class for who needs less in the way, who is done early and who reads another language at home. Their
 * names come from the class's own work, and never from a guess: with none, it only says what to do.
 */
export async function MadeToFit({
  page: { content, item, otherLanguages, shared },
  schoolClass: { classSubjectId, taughtItemIds },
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
          {behind.length > 0 && <Faces students={behind} />}
          <ListRowContent>
            <ListRowTitle>
              {behind.length > 0
                ? nameAll({ locale, students: behind })
                : t({ description: "Students who need less in the way.", message: "Behind" })}
            </ListRowTitle>
            <ListRowDescription className="leading-5" lang={shared.language}>
              {content.plan.behind}
            </ListRowDescription>
          </ListRowContent>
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
            <Faces students={students} />
            <ListRowContent>
              <ListRowTitle>{nameAll({ locale, students })}</ListRowTitle>
              <ListRowDescription>
                {new Intl.DisplayNames(locale, { type: "language" }).of(language)}
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
