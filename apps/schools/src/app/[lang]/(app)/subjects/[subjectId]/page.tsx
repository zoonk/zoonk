import { ListPage } from "@/components/app/list-page";
import { StudentChildPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { LanguageStudent } from "@/components/language/language-student";
import { OwnCertificateDoor } from "@/components/student-app/own-certificate-door";
import { SubjectUnits } from "@/components/student-app/subject-units";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSubjectPath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMySubject } from "@zoonk/core/schools/student/get-my-subjects";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/subjects/[subjectId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { title: t({ description: "A school subject, such as math.", message: "Subject" }) };
}

async function Subject({ back, params }: Props & { back: { href: string; label: string } }) {
  const [language, { subjectId }] = await Promise.all([getAppLocale(), params]);
  const answer = await getMySubject({ classSubjectId: subjectId });

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next={getSubjectPath(subjectId)} />;
  }

  const { finishedCourseId, languages, others, speakingCourseId, subject, units } =
    readyOrMissing(answer);

  return (
    <StudentChildPage
      back={back}
      className="gap-9"
      title={readName({ language, languages, name: subject.name })}
    >
      {finishedCourseId && (
        <OwnCertificateDoor classSubjectId={subjectId} courseId={finishedCourseId} />
      )}
      {speakingCourseId && (
        <CoverShelf>
          <LanguageStudent classSubjectId={subjectId} courseId={speakingCourseId} />
        </CoverShelf>
      )}
      <SubjectUnits languages={languages} others={others} subject={subject} units={units} />
    </StudentChildPage>
  );
}

export default async function SubjectPage(props: Props) {
  const t = await getExtracted();
  const back = { href: "/subjects", label: t("Subjects") };

  return (
    <ListPage back={back}>
      <Subject {...props} back={back} />
    </ListPage>
  );
}
