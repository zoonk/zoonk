import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPageSkeleton } from "@/components/class/class-page-skeleton";
import { readClassPaths, readStuckGroups } from "@/components/class/read-stuck";
import { StuckCover } from "@/components/class/stuck-cover";
import { AddStudents } from "@/components/classes/add-students";
import { toClassView } from "@/components/classes/to-class-view";
import { ClassCircle } from "@/components/look/class-circle";
import { SchoolCover } from "@/components/look/school-cover";
import { StudentWall } from "@/components/look/student-wall";
import { getClassStudentsPath } from "@/lib/class-paths";
import { isByNumber } from "@/lib/is-by-number";
import { getAddStudentPath, getClassPath, getStudentPath } from "@/lib/school-paths";
import { getClassSetup } from "@zoonk/core/schools/classes/get-classes";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/students">, "params">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Students") };
}

/** The class as whoever may type its names changes it. A school brings its list instead. */
async function readNamesSetup(classId: string) {
  const [language, setup] = await Promise.all([getAppLocale(), getClassSetup({ classId })]);

  return setup.status === "ready" && setup.data.takesNames
    ? toClassView({ language, setup: setup.data })
    : null;
}

async function Students({ params }: Params) {
  const [t, { classId }] = await Promise.all([getExtracted(), params]);
  const answer = isUuid(classId) ? await getClass({ classId }) : notFound();

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassStudentsPath(classId)} />;
  }

  if (answer.status !== "ready") {
    notFound();
  }

  const { data: seen } = answer;
  const { may, name, schoolId, students } = seen;

  const [groups, paths, isNumbered, setup, areas] = await Promise.all([
    readStuckGroups(seen),
    readClassPaths(seen),
    isByNumber(schoolId),
    may.changeClass ? readNamesSetup(classId) : null,
    getMyAreas({ schoolId }),
  ]);

  const waiting = new Set(paths.needs.flatMap(({ personIds }) => personIds));

  const readPath = (personId: string) => {
    const path = paths.paths.find((one) => one.personId === personId);

    const needs = path?.stillNeeds
      ? t({
          description:
            "Said by a screen reader of a student who finished a learning path and still can't do what it was for.",
          message: "still needs a hand",
        })
      : t({
          description: "[skill-level] A student got most of the last questions on a skill wrong.",
          message: "Needs a hand",
        });

    return {
      needs: path?.stillNeeds || waiting.has(personId) ? needs : undefined,
      path: path && { share: path.done / path.of },
    };
  };

  // A school that keeps its own list adds a student to the school, and says the class there.
  const addsOne = !setup && may.changeClass && areas.people === "change";

  return (
    <PlaceChildPage
      actions={setup && students.length > 0 && <AddStudents schoolClass={setup} />}
      back={{ href: getClassPath(classId), label: name }}
      title={t("Students")}
    >
      {students.length > 0 ? (
        <>
          <StuckCover groups={groups} needs={paths.needs} seen={seen} />
          <StudentWall
            label={t("Students")}
            students={students.map(({ alerts, name: called, number, personId }) => ({
              alerts,
              href: getStudentPath(personId),
              name: called,
              number: isNumbered ? number : null,
              personId,
              ...readPath(personId),
            }))}
          />
        </>
      ) : (
        <CoverShelf>
          <SchoolCover
            actions={
              (setup && <AddStudents isMain schoolClass={setup} />) ??
              (addsOne && (
                <EnterLink href={getAddStudentPath(classId)} size="lg">
                  {t("Add a student")}
                </EnterLink>
              ))
            }
            art={<ClassCircle className="size-24 sm:size-32" name={name} />}
            ground={setup || addsOne ? "next" : "calm"}
            title={
              setup || addsOne
                ? t({
                    description:
                      "Asks a teacher who the students of a class are. {name} is the class.",
                    message: "Who’s in {name}?",
                    values: { name },
                  })
                : t("No students yet")
            }
          />
        </CoverShelf>
      )}
    </PlaceChildPage>
  );
}

export default function StudentsPage({ params }: Params) {
  return (
    <Suspense fallback={<ClassPageSkeleton />}>
      <Students params={params} />
    </Suspense>
  );
}
