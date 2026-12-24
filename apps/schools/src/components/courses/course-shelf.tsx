import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { CourseCard, type CourseView } from "./course-card";

function Cards({
  courses,
  ...given
}: Omit<React.ComponentProps<typeof CourseCard>, "course"> & { courses: readonly CourseView[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
      {courses.map((course) => (
        <CourseCard course={course} key={course.key} {...given} />
      ))}
    </ul>
  );
}

/** The courses one grade can have, its official ones first. */
export function CourseShelf({
  canGiveGrade,
  grade,
  grades,
  official,
  others,
  schoolId,
}: {
  canGiveGrade: boolean;
  grade: string;
  grades: { key: string; name: string }[];
  official: CourseView[];
  others: CourseView[];
  schoolId: string;
}) {
  const t = useExtracted();
  const given = { canGiveGrade, grade, schoolId };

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
      <div className="flex flex-col gap-9">
        {official.length > 0 && <Cards courses={official} {...given} />}
        {others.length > 0 && (
          <PageSection>
            <PageSectionTitle>{t("More from Zoonk")}</PageSectionTitle>
            <Cards courses={others} {...given} />
          </PageSection>
        )}
        {official.length + others.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {t("Pick a curriculum for this grade’s subjects, and their courses show up here.")}
          </p>
        )}
      </div>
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
