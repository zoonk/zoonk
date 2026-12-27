import { NoClasses } from "@/components/classes/no-classes";
import { CourseShelf, CourseShelfSkeleton } from "@/components/courses/course-shelf";
import { NoCurriculum } from "@/components/grading/no-curriculum";
import { LibraryListPage } from "@/components/library/library-list-page";
import { canKeepClasses, canUseLibrary } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { COURSES_PATH } from "@/lib/school-paths";
import { getCourseShelf } from "@zoonk/core/schools/courses/get-course-shelf";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Search = Pick<PageProps<"/[lang]/library/courses">, "searchParams">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add courses") };
}

async function Shelf({
  canGiveGrade,
  canMakeClass,
  schoolId,
  searchParams,
}: Search & { canGiveGrade: boolean; canMakeClass: boolean; schoolId: string }) {
  const [t, language, { grade: asked }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    searchParams,
  ]);

  const { classes, grade, grades, languages, official, others } = readyOrMissing(
    await getCourseShelf({ grade: typeof asked === "string" ? asked : undefined, schoolId }),
  );

  if (!grade) {
    return <NoClasses canAdd={canMakeClass} />;
  }

  const read = (name: Record<string, string>) => readName({ language, languages, name });

  const withNames = (has: { classId: string; has: boolean }[]) =>
    has.map((one) => ({ ...one, name: classes.find(({ id }) => id === one.classId)?.name ?? "" }));

  return (
    <CourseShelf
      canGiveGrade={canGiveGrade}
      empty={
        <NoCurriculum>
          {t("Pick a curriculum for this grade’s subjects, and their courses show up here.")}
        </NoCurriculum>
      }
      grade={grade}
      grades={grades.map(({ key, name }) => ({ key, name: read(name) }))}
      official={official.map((course) => ({
        classes: withNames(course.classes),
        courseId: course.courseId,
        imageUrl: null,
        key: course.key,
        size: t("{count, plural, one {# skill} other {# skills}}", { count: course.items }),
        subject: course.key,
        title: read(course.name),
      }))}
      others={others.map((course) => ({
        classes: withNames(course.classes),
        courseId: course.id,
        imageUrl: course.imageUrl,
        key: course.id,
        size: t("{count, plural, one {# lesson} other {# lessons}}", { count: course.lessons }),
        subject: null,
        title: course.title,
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
          canMakeClass={canKeepClasses(areas)}
          schoolId={school.id}
          searchParams={searchParams}
        />
      )}
    </LibraryListPage>
  );
}
