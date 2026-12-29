import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassDownload } from "@/components/class/class-download";
import { ClassPage } from "@/components/class/class-page";
import { ClassSubjects } from "@/components/class/class-subjects";
import { StuckGroup } from "@/components/class/stuck-group";
import { StudentList } from "@/components/class/student-list";
import { AddStudents } from "@/components/classes/add-students";
import { SubjectsSetup } from "@/components/classes/subjects-setup";
import { toClassView, toPerson } from "@/components/classes/to-class-view";
import { isByNumber } from "@/lib/is-by-number";
import { getClassPath } from "@/lib/school-paths";
import { getClassSetup, getTeachers } from "@zoonk/core/schools/classes/get-classes";
import {
  type ClassLearningView,
  getClassLearning,
} from "@zoonk/core/schools/day/get-class-learning";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { listSkillsToGive } from "@zoonk/core/schools/work/get-to-give";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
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

/** What changes who teaches the class, for whoever keeps it. */
async function readSetup({ classId, schoolId }: { classId: string; schoolId: string }) {
  const [language, setup, teachers] = await Promise.all([
    getAppLocale(),
    getClassSetup({ classId }),
    getTeachers({ schoolId }),
  ]);

  return setup.status === "ready" && teachers.status === "ready"
    ? {
        schoolClass: toClassView({ language, setup: setup.data }),
        teachers: teachers.data.teachers.map((teacher) => toPerson(teacher)),
      }
    : null;
}

async function Class({ params }: Props) {
  const [t, { classId }] = await Promise.all([getExtracted(), params]);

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
  const { may, name, schoolId, students, subjects, taught } = seen;

  const learned = await Promise.all(
    subjects
      .filter(({ hasWork }) => hasWork && may.seeLearning)
      .map(async ({ id }) => ({ id, learning: await getClassLearning({ classSubjectId: id }) })),
  );

  const setup = may.changeClass ? await readSetup({ classId, schoolId }) : null;

  // Whoever keeps the class names its teachers there. Anybody else came for a colleague, once there is one.
  const named = taught.filter(({ teachers }) => teachers !== null);
  const hasColleagues = named.some(({ isMine }) => !isMine);

  // On a phone, whoever keeps the class came for who teaches it, and its teacher for the students.
  const subjectList = setup ? (
    <div className={cn(!setup.schoolClass.isAlone && "max-lg:order-first")}>
      <SubjectsSetup {...setup} />
    </div>
  ) : (
    hasColleagues && <ClassSubjects languages={seen.languages} taught={named} />
  );

  // One at a time, whichever of their subjects it's in.
  const [stuck] = learned
    .flatMap(({ id, learning }) =>
      learning?.group ? [{ group: learning.group, id, skills: learning.skills }] : [],
    )
    .toSorted((a, b) => b.group.personIds.length - a.group.personIds.length);

  const practice = stuck
    ? await listSkillsToGive({
        classSubjectId: stuck.id,
        personIds: stuck.group.personIds,
        skillIds: [stuck.group.skillId],
      })
    : [];

  return (
    <ClassPage seen={seen} tab="students">
      {stuck && (
        <StuckGroup
          classSubjectId={stuck.id}
          group={stuck.group}
          hasPractice={practice.length > 0}
          seen={seen}
          skills={stuck.skills}
        />
      )}
      <div
        className={cn(
          "grid items-start gap-9",
          subjectList && "lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16",
        )}
      >
        <div className="flex min-w-0 flex-col gap-7">
          {students.length > 0 ? (
            <StudentList
              isNumbered={await isByNumber(schoolId)}
              needs={nameNeeds(learned)}
              students={students}
            />
          ) : (
            <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {setup?.schoolClass.takesNames && <AddStudents schoolClass={setup.schoolClass} />}
            {students.length > 0 && (
              <ClassDownload classId={classId} className={name} schoolId={schoolId} />
            )}
          </div>
        </div>
        {subjectList}
      </div>
    </ClassPage>
  );
}

type Learned = { learning: ClassLearningView | null };

/** The skills each student needs a hand with, in every subject on this page. */
function nameNeeds(learned: readonly Learned[]): ReadonlyMap<string, readonly string[]> {
  const all = learned.flatMap(({ learning }) =>
    Object.entries(learning?.needs ?? {}).map(([personId, skillIds]) => ({
      names: skillIds.flatMap((id) => learning?.skills.find((one) => one.id === id)?.name || []),
      personId,
    })),
  );

  return new Map(
    [...Map.groupBy(all, ({ personId }) => personId)].flatMap(([personId, own]) => {
      const names = own.flatMap((one) => one.names);
      return names.length > 0 ? [[personId, names] as const] : [];
    }),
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
