import { CourseShelf, CourseShelfSkeleton } from "@/components/courses/course-shelf";
import { LibraryListPage } from "@/components/library/library-list-page";
import { canKeepClasses, canUseLibrary } from "@/lib/can-open";
import { getCourseCover } from "@/lib/course-cover";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { COURSES_PATH } from "@/lib/school-paths";
import { getCourseShelf } from "@zoonk/core/schools/courses/get-course-shelf";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Search = Pick<PageProps<"/[lang]/library/courses">, "searchParams">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add courses") };
}

async function Shelf({
  canGiveGrade,
  schoolId,
  searchParams,
}: Search & { canGiveGrade: boolean; schoolId: string }) {
  const [language, { grade: asked }] = await Promise.all([getAppLocale(), searchParams]);

  const { classes, courses, grade, grades, languages } = readyOrMissing(
    await getCourseShelf({ grade: typeof asked === "string" ? asked : undefined, schoolId }),
  );

  // Only an old address gets here: nothing links to this page for younger grades, whose courses are there already.
  if (!grade) {
    return notFound();
  }

  return (
    <CourseShelf
      canGiveGrade={canGiveGrade}
      courses={courses.map(({ imageUrl, ...course }) => ({
        ...course,
        classes: course.classes.map((one) => ({
          ...one,
          name: classes.find(({ id }) => id === one.classId)?.name ?? "",
        })),
        cover: getCourseCover(imageUrl),
      }))}
      grade={grade}
      grades={grades.map(({ key, name }) => ({
        key,
        name: readName({ language, languages, name }),
      }))}
      schoolId={schoolId}
    />
  );
}

export default async function CoursesPage({ searchParams }: Search) {
  const t = await getExtracted();

  return (
    <LibraryListPage
      can={canUseLibrary}
      fallback={<CourseShelfSkeleton />}
      next={COURSES_PATH}
      title={t("Add courses")}
    >
      {({ areas, school }) => (
        <Shelf
          canGiveGrade={canKeepClasses(areas)}
          schoolId={school.id}
          searchParams={searchParams}
        />
      )}
    </LibraryListPage>
  );
}
