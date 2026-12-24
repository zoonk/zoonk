import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { OwnCertificateRow } from "@/components/student-app/own-certificate-row";
import { SubjectUnits } from "@/components/student-app/subject-units";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSubjectPath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMySubject } from "@zoonk/core/schools/student/get-my-subjects";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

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

  const { finishedCourseId, languages, others, subject, units } = readyOrMissing(answer);

  return (
    <PlaceChildPage
      back={back}
      className="gap-9"
      title={readName({ language, languages, name: subject.name })}
    >
      {finishedCourseId && (
        <OwnCertificateRow classSubjectId={subjectId} courseId={finishedCourseId} />
      )}
      <SubjectUnits others={others} units={units} />
    </PlaceChildPage>
  );
}

export default async function SubjectPage(props: Props) {
  const t = await getExtracted();
  const back = { href: "/subjects", label: t("Subjects") };

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={back} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Subject {...props} back={back} />
    </Suspense>
  );
}
