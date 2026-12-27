import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassDownload } from "@/components/class/class-download";
import { ClassPage } from "@/components/class/class-page";
import { StuckGroup } from "@/components/class/stuck-group";
import { StudentList } from "@/components/class/student-list";
import { SubjectTabs } from "@/components/class/subject-tabs";
import { getClassPath, getClassSubjectPath } from "@/lib/school-paths";
import { getClassLearning } from "@zoonk/core/schools/day/get-class-learning";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]">;

const ROWS = 8;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one class.", message: "Class" }) };
}

async function Class({ params, searchParams }: Props) {
  const [t, { classId }, query] = await Promise.all([getExtracted(), params, searchParams]);

  if (!isUuid(classId)) {
    notFound();
  }

  const answer = await getClass({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassPath(classId)} />;
  }

  if (answer.status !== "ready") {
    notFound();
  }

  const { data: seen } = answer;
  const worked = seen.subjects.filter(({ hasWork }) => hasWork);
  const picked = worked.find(({ id }) => id === query.subject);
  const subject = picked ?? worked[0];

  const learning =
    subject && seen.may.seeLearning ? await getClassLearning({ classSubjectId: subject.id }) : null;

  const stuck = new Set(learning?.group?.personIds);

  const students = [
    ...seen.students.filter(({ personId }) => stuck.has(personId)),
    ...seen.students.filter(({ personId }) => !stuck.has(personId)),
  ];

  return (
    <ClassPage askedSubjectId={picked?.id} seen={seen} subjectId={subject?.id} tab="students">
      {worked.length > 1 && seen.may.seeLearning && (
        <SubjectTabs
          current={subject?.id}
          languages={seen.languages}
          subjects={worked}
          toPath={(subjectId) => getClassSubjectPath({ classId, subjectId })}
        />
      )}
      {subject && learning?.group && (
        <StuckGroup
          classId={classId}
          classSubjectId={subject.id}
          group={learning.group}
          skills={learning.skills}
          students={seen.students}
        />
      )}
      {students.length > 0 ? (
        <>
          <StudentList
            hasFamilies={seen.hasFamilies}
            noteKinds={seen.noteKinds}
            states={learning?.students ?? {}}
            students={students}
          />
          <ClassDownload classId={classId} className={seen.name} schoolId={seen.schoolId} />
        </>
      ) : (
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      )}
    </ClassPage>
  );
}

function ClassSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} title={<PendingTitle />}>
      <div aria-hidden="true" className="flex flex-col gap-5">
        {Array.from({ length: ROWS }, (_, index) => (
          <div className="flex items-center gap-3" key={index}>
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-4 w-40 rounded-sm" />
          </div>
        ))}
      </div>
    </PlaceChildPage>
  );
}

export default async function ClassRoute(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <ClassSkeleton
          back={{
            href: "/classes",
            label: t({
              description: "The groups of students a school teaches.",
              message: "Classes",
            }),
          }}
        />
      }
    >
      <Class {...props} />
    </Suspense>
  );
}
