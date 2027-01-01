import { SchoolRootPage, StudentChildPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { Door, Doors } from "@/components/look/doors";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { getOwnSubjectPicture } from "@/components/student-app/item-picture";
import { isYoung } from "@/components/student-app/student-ages";
import { getSubjectPath } from "@/lib/own-subject-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentCertificatePath } from "@/lib/school-paths";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getCertificates } from "@zoonk/core/schools/student/get-certificates";
import { getMySubjects } from "@zoonk/core/schools/student/get-my-subjects";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PictureCardSkeleton, PictureCards } from "@zoonk/learn/_components/picture-card";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Subjects") };
}

/** What their school calls their grades, once a teacher shared something. */
async function readMarksName({
  language,
  me: { personId, schoolId },
}: {
  language: string;
  me: { personId: string; schoolId: string };
}): Promise<string | null> {
  const [marks, words] = await Promise.all([
    getSharedMarks({ personId }),
    getSchoolWords({ language, schoolId }),
  ]);

  return marks.status === "ready" && marks.data && words ? words.myMarks : null;
}

/** A card for each subject, then their grades and every course they finished here, whatever year it was. */
async function Subjects() {
  const [t, language, answer, me] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMySubjects(),
    getMyName(),
  ]);

  if (answer.status === "signedOut" || !me?.isStudent) {
    return <SignInGate isStudents next="/subjects" />;
  }

  const { languages, subjects } = readyOrMissing(answer);

  const [marksName, finished] = await Promise.all([
    readMarksName({ language, me }),
    getCertificates({ personId: me.personId }),
  ]);

  const certificates = finished.status === "ready" ? finished.data.certificates : [];

  if (subjects.length === 0 && !marksName && certificates.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          ground="calm"
          picture={getKindPicture("nothing")}
          title={t("Nothing here yet")}
        />
      </CoverShelf>
    );
  }

  return (
    <Doors>
      {subjects.map(({ id, name, ...subject }) => (
        <Door
          key={id}
          open={{ href: getSubjectPath(id) }}
          picture={getOwnSubjectPicture({ languages, subject })}
          title={readName({ language, languages, name })}
        />
      ))}
      {marksName && <Door kind="grades" open={{ href: "/my-marks" }} title={marksName} />}
      {certificates.map(({ code, title }) => (
        <Door
          key={code}
          kind="reportCard"
          open={{ href: getStudentCertificatePath({ code, personId: me.personId }) }}
          title={title}
        >
          {t({ description: "Under a course a student finished.", message: "Certificate" })}
        </Door>
      ))}
    </Doors>
  );
}

function SubjectsSkeleton() {
  return (
    <PictureCards aria-hidden="true">
      <PictureCardSkeleton />
      <PictureCardSkeleton />
      <PictureCardSkeleton />
      <PictureCardSkeleton />
    </PictureCards>
  );
}

/** A child who doesn't read yet has no places in a menu, so this page has its own way back. */
async function SubjectsFrame() {
  const [t, me] = await Promise.all([getExtracted(), getMyName()]);

  const content = (
    <Suspense fallback={<SubjectsSkeleton />}>
      <Subjects />
    </Suspense>
  );

  return me?.isStudent && isYoung(me.age) ? (
    <StudentChildPage back={{ href: "/today", label: t("Today") }} title={t("Subjects")}>
      {content}
    </StudentChildPage>
  ) : (
    <SchoolRootPage title={t("Subjects")}>{content}</SchoolRootPage>
  );
}

export default async function SubjectsPage() {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <SchoolRootPage title={t("Subjects")}>
          <SubjectsSkeleton />
        </SchoolRootPage>
      }
    >
      <SubjectsFrame />
    </Suspense>
  );
}
