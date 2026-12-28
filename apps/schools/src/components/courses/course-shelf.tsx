import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { CourseCard, type CourseView } from "./course-card";

/** The courses one grade can have beside what it's taught. */
export function CourseShelf({
  canGiveGrade,
  courses,
  grade,
  grades,
  schoolId,
}: Omit<React.ComponentProps<typeof CourseCard>, "course"> & {
  courses: readonly CourseView[];
  grades: { key: string; name: string }[];
}) {
  const t = useExtracted();

  return (
    <PageTabsGroup>
      {grades.length > 1 && (
        <PageTabs label={t("Grades")}>
          {grades.map(({ key, name }) => (
            <PageTab
              current={key === grade}
              href={`/library/courses?grade=${encodeURIComponent(key)}`}
              key={key}
            >
              {name}
            </PageTab>
          ))}
        </PageTabs>
      )}
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {courses.map((course) => (
          <CourseCard
            canGiveGrade={canGiveGrade}
            course={course}
            grade={grade}
            key={course.id}
            schoolId={schoolId}
          />
        ))}
      </ul>
    </PageTabsGroup>
  );
}

const CARDS = ["a", "b", "c", "d", "e", "f"];

export function CourseShelfSkeleton() {
  return (
    <ul aria-hidden="true" className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
      {CARDS.map((card) => (
        <li
          className="ring-border flex items-center gap-4 rounded-2xl p-4 ring-1 ring-inset"
          key={card}
        >
          <Skeleton className="size-16 rounded-xl" />
          <span className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28 rounded-sm" />
            <Skeleton className="h-3 w-16 rounded-sm" />
          </span>
        </li>
      ))}
    </ul>
  );
}
