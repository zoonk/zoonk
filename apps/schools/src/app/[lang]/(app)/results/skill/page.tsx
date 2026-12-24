import { SignInGate } from "@/components/app/sign-in-gate";
import { Face } from "@/components/class/face";
import { getSquarePath, readMeasure, readSquare } from "@/components/results/results-path";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentPath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  getResultSkills,
  getResults,
  getStuckStudents,
} from "@zoonk/core/schools/results/get-results";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/results/skill">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "How the whole school is doing.", message: "Results" }) };
}

/** By class and by name, with no number beside anybody: it's whom to help, never who's worst. */
async function Students({ searchParams }: Pick<Props, "searchParams">) {
  const search = await searchParams;
  const asked = readSquare(search) ?? notFound();
  const skillId = isUuid(search.skill) ? search.skill : notFound();
  const { gradeKey, schoolId, subjectKey, termKey } = asked;

  const [t, locale, answer, seen, results] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getStuckStudents({ ...asked, skillId }),
    getResultSkills(asked),
    getResults({ measure: readMeasure(search), schoolId, termKey }),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/results" />;
  }

  const { students } = readyOrMissing(answer);
  const skill = readyOrMissing(seen).skills.find((one) => one.skillId === skillId) ?? notFound();
  const { languages, measure, subjects } = readyOrMissing(results) ?? notFound();
  const subject = subjects.find(({ key }) => key === subjectKey) ?? notFound();

  return (
    <PlaceChildPage
      back={{
        href: getSquarePath({ gradeKey, measure, schoolId, subjectKey, termKey }),
        label: readName({ language: locale, languages, name: subject.name }),
      }}
      title={skill.name}
    >
      {students.length > 0 ? (
        <PageSection>
          <PageSectionTitle>{t("Got half or more wrong")}</PageSectionTitle>
          <ListGroup>
            {students.map(({ className, initials, name, personId }) => (
              <ListRowLink href={getStudentPath(personId)} key={personId}>
                <ListRowLeading>
                  <Face initials={initials} />
                </ListRowLeading>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="font-mono text-xs">{className}</ListRowTrailing>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nobody got half or more wrong")}</p>
      )}
    </PlaceChildPage>
  );
}

export default async function SkillStudentsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{
            href: "/results",
            label: t({ description: "How the whole school is doing.", message: "Results" }),
          }}
          title={<PendingTitle />}
        >
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Students searchParams={searchParams} />
    </Suspense>
  );
}
