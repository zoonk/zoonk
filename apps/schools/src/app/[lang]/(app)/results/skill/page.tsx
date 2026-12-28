import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getSquarePath, readMeasure, readSquare } from "@/components/results/results-path";
import { StudentRows } from "@/components/results/student-rows";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  getResultSkills,
  getResults,
  getStuckStudents,
} from "@zoonk/core/schools/results/get-results";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/results/skill">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "How the whole school is doing.", message: "Results" }) };
}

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
          <StudentRows students={students} />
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
    <ListPage
      back={{
        href: "/results",
        label: t({ description: "How the whole school is doing.", message: "Results" }),
      }}
    >
      <Students searchParams={searchParams} />
    </ListPage>
  );
}
