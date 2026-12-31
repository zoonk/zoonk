import { SignInGate } from "@/components/app/sign-in-gate";
import { CourseCard } from "@/components/courses/course-card";
import { ReadPage } from "@/components/library/page-skeleton";
import { PickInTitle } from "@/components/library/pick-in-title";
import { canKeepClasses } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassCoursesPath, getClassPath } from "@/lib/school-paths";
import { getCourseShelf } from "@zoonk/core/schools/courses/get-course-shelf";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/classes/[classId]/courses">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add a course") };
}

/** Our own courses a class can have beside what it's taught, in a grade old enough for them. */
async function ClassCourses({ params, searchParams }: Props) {
  const [t, language, { classId: asked }, { grade: askedGrade }, current] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    params,
    searchParams,
    getCurrentSchool(),
  ]);

  const classId = readId(asked) ?? notFound();
  const seen = await getClass({ classId });

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassCoursesPath(classId)} />;
  }

  const { name, schoolId } = readyOrMissing(seen);

  const { courses, grade, grades, languages } = readyOrMissing(
    await getCourseShelf({
      classId,
      grade: typeof askedGrade === "string" ? askedGrade : undefined,
      schoolId,
    }),
  );

  // Nothing links here for a grade too young for one.
  if (!grade) {
    return notFound();
  }

  const nameGrade = (key: string) =>
    readName({ language, languages, name: grades.find((one) => one.key === key)?.name ?? {} });

  return (
    <PlaceChildPage
      action={
        <PickInTitle
          current={grade}
          label={t("Grade")}
          options={grades.map(({ key }) => ({
            href: getClassCoursesPath(classId, key),
            key,
            name: nameGrade(key),
          }))}
        />
      }
      back={{ href: getClassPath(classId), label: name }}
      title={t("Add a course")}
    >
      <PictureCards>
        {courses.map(({ classes, id, lessons, picture, title }) => (
          <CourseCard
            classId={classId}
            className={name}
            course={{
              has: classes.some((one) => one.classId === classId && one.has),
              id,
              lessons,
              picture,
              title,
            }}
            grade={grade}
            gradeName={nameGrade(grade)}
            key={id}
            mayGiveGrade={current !== null && canKeepClasses(current.areas)}
            schoolId={schoolId}
          />
        ))}
      </PictureCards>
    </PlaceChildPage>
  );
}

export default function ClassCoursesPage(props: Props) {
  return (
    <ReadPage from="classes">
      <ClassCourses {...props} />
    </ReadPage>
  );
}
