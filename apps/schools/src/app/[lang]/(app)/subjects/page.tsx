import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentCertificatePath, getSubjectPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getCertificates } from "@zoonk/core/schools/student/get-certificates";
import { getMySubjects } from "@zoonk/core/schools/student/get-my-subjects";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { AwardIcon } from "lucide-react";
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
          {/* An empty bar has nothing to say. */}
          {share !== null && share > 0 && (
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

/** Every course they finished here, whatever year it was. */
async function Certificates() {
  const [t, me] = await Promise.all([getExtracted(), getMyName()]);
  const answer = me?.isStudent ? await getCertificates({ personId: me.personId }) : null;
  const certificates = answer?.status === "ready" ? answer.data.certificates : [];

  return (
    me &&
    certificates.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
        <ListGroup>
          {certificates.map(({ code, language, title }) => (
            <ListRowLink
              href={getStudentCertificatePath({ code, personId: me.personId })}
              key={code}
            >
              <ListRowIcon>
                <AwardIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle lang={language}>{title}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    )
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
      <Suspense fallback={null}>
        <Certificates />
      </Suspense>
    </SchoolRootPage>
  );
}
