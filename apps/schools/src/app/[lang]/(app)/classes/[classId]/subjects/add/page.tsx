import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPageSkeleton } from "@/components/class/class-page-skeleton";
import { AddSubject } from "@/components/classes/add-subject";
import { readClassView } from "@/components/classes/read-class-view";
import { getAddSubjectPath } from "@/lib/class-paths";
import { getClassPath } from "@/lib/school-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getCourseShelf } from "@zoonk/core/schools/courses/get-course-shelf";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/subjects/add">, "params">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add a subject") };
}

async function Add({ params }: Params) {
  const [t, person, { classId }] = await Promise.all([getExtracted(), getSignedInPerson(), params]);

  if (!person) {
    return <SignInGate next={getAddSubjectPath(classId)} />;
  }

  const schoolClass = await readClassView(classId);
  const { gradeKeys, name, schoolId, subjects } = schoolClass;

  // A class of a grade old enough for our own courses can have one of them too.
  const shelf = await getCourseShelf({ grade: gradeKeys[0], schoolId });
  const hasCourses = shelf.status === "ready" && gradeKeys.includes(shelf.data.grade ?? "");

  return (
    <PlaceChildPage
      back={{ href: getClassPath(classId), label: name }}
      title={
        subjects.length > 0
          ? t({
              description: "Asks which subject a class gets besides those it has.",
              message: "What else does {name} learn?",
              values: { name },
            })
          : t({
              description: "Asks which subjects a class has. {name} is the class.",
              message: "What does {name} learn?",
              values: { name },
            })
      }
    >
      <AddSubject coursesGrade={hasCourses ? shelf.data.grade : null} schoolClass={schoolClass} />
    </PlaceChildPage>
  );
}

export default function AddSubjectPage({ params }: Params) {
  return (
    <Suspense fallback={<ClassPageSkeleton />}>
      <Add params={params} />
    </Suspense>
  );
}
