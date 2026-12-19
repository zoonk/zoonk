import { AdminNameCell } from "@/components/admin-name-cell";
import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  AdminTableCount,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminPagination } from "@/components/pagination";
import { StateMark } from "@/components/state-mark";
import { type ListedCourse, listCourses } from "@/data/courses/list-courses";
import { languageName } from "@/lib/language-filter";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { TableCell } from "@zoonk/ui/components/table";

const columns: AdminTableColumn[] = [
  { label: "Course", twoLines: true },
  { label: "Language", phone: "hide" },
  { align: "right", label: "Chapters", phone: "fact" },
  { align: "right", label: "Lessons written", phone: "hide", size: "wide" },
  { label: "Learners see it", phone: "fact", size: "wide" },
];

function CourseRow({ course }: { course: ListedCourse }) {
  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/courses/${course.id}`}
        note={course.organization?.name ?? course.slug}
        title={course.title}
      />
      <TableCell>{languageName(course.language)}</TableCell>
      <AdminTableCount count={course.chapterCount} one="chapter" />
      <TableCell numeric>{course.writtenLessonCount.toLocaleString("en")}</TableCell>
      <TableCell>
        {course.isPublished ? (
          <StateMark state="completed">Published</StateMark>
        ) : (
          <StateMark state="archived">Hidden</StateMark>
        )}
      </TableCell>
    </AdminTableRow>
  );
}

export async function CourseList({
  searchParams,
}: {
  searchParams: PageProps<"/courses">["searchParams"];
}) {
  const { page, limit, search } = parseSearchParams(await searchParams);

  return <CachedCourseList limit={limit} page={page} search={search} />;
}

/** Primitive props make each list state its own cache entry. */
async function CachedCourseList({
  limit,
  page,
  search,
}: {
  limit: number;
  page: number;
  search?: string;
}) {
  "use cache: private";

  const {
    courses,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listCourses({ limit, offset, search }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={emptyListLabel({ noun: "courses", search })}
        isEmpty={courses.length === 0}
      >
        {courses.map((course) => (
          <CourseRow course={course} key={course.id} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/courses"
        limit={limit}
        page={shownPage}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function CourseListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
