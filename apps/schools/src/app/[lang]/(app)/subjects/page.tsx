import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSubjectPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMySubjects } from "@zoonk/core/schools/student/get-my-subjects";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Subjects") };
}

async function Subjects() {
  const [t, language, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMySubjects(),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next="/subjects" />;
  }

  const { languages, subjects } = readyOrMissing(answer);

  if (subjects.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("Nothing here yet")}</p>;
  }

  return (
    <ListGroup>
      {subjects.map(({ id, key, name, share }) => (
        <ListRowLink href={getSubjectPath(id)} key={id}>
          <ListRowLeading>
            <SubjectGlyph subject={getSchoolSubject(key)} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{readName({ language, languages, name })}</ListRowTitle>
          </ListRowContent>
          {share !== null && (
            <ListRowTrailing>
              <span className="sr-only">{t("{share, number, percent} done", { share })}</span>
              <Meter as="span" className="w-24 sm:w-64">
                <MeterFill as="span" className="bg-success" share={share} />
              </Meter>
            </ListRowTrailing>
          )}
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

/** One tap away, once a teacher shared something. */
async function MarksLink() {
  const [language, me] = await Promise.all([getAppLocale(), getMyName()]);

  const [marks, words] = me?.isStudent
    ? await Promise.all([
        getSharedMarks({ personId: me.personId }),
        getSchoolWords({ language, schoolId: me.schoolId }),
      ])
    : [];

  return marks?.status === "ready" && marks.data && words ? (
    <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href="/my-marks">
      {words.myMarks}
    </LearnLink>
  ) : null;
}

export default async function SubjectsPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <MarksLink />
        </Suspense>
      }
      title={t("Subjects")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Subjects />
      </Suspense>
    </SchoolRootPage>
  );
}
