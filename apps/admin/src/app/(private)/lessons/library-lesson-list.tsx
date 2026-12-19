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
import { type ListedLibraryLesson, listLibraryLessons } from "@/data/lessons/list-library-lessons";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDate, toWords } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { type LibraryLessonStatus, libraryLessonStatusLabels } from "@/lib/library-lesson-filters";
import { loadAdminPage } from "@/lib/load-admin-page";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

const columns: AdminTableColumn[] = [
  { label: "Lesson", twoLines: true },
  { label: "Course and chapter", phone: "hide", size: "text", twoLines: true },
  { label: "State", phone: "fact", size: "wide" },
  { align: "right", label: "Screens", phone: "fact" },
  { align: "right", label: "Updated", phone: "hide" },
];

function LessonState({ lesson }: { lesson: ListedLibraryLesson }) {
  if (lesson.setAsideAt) {
    return <StateMark state="quarantined">{libraryLessonStatusLabels.setAside}</StateMark>;
  }

  return (
    <StateMark state={lesson.contentStatus}>
      {libraryLessonStatusLabels[lesson.contentStatus]}
    </StateMark>
  );
}

async function LessonRow({ lesson }: { lesson: ListedLibraryLesson }) {
  const timeZone = await getAdminTimeZone();
  const chapters = lesson._count.chapters;

  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/lessons/${lesson.id}`}
        note={[
          languageName(lesson.language),
          toWords(lesson.level),
          lesson.visibility === "private" && "Private",
        ]
          .filter(Boolean)
          .join(FACT_SEPARATOR)}
        title={lesson.title}
      />
      <TableCell>
        <span className="block truncate">{lesson.homeChapter?.homeCourse?.title}</span>
        <span className="block truncate text-xs">
          {lesson.homeChapter?.title ?? "No chapter"}
          {chapters > 1 ? ` · in ${formatCount(chapters, "chapter")}` : ""}
        </span>
      </TableCell>
      <TableCell>
        <LessonState lesson={lesson} />
      </TableCell>
      <AdminTableCount count={lesson._count.steps} one="screen" />
      <TableCell>{formatDate(lesson.updatedAt, { timeZone })}</TableCell>
    </AdminTableRow>
  );
}

/** Primitive props make each filtered list its own cache entry. */
export async function LibraryLessonList({
  limit,
  model,
  page,
  promptVersion,
  search,
  status,
}: {
  limit: number;
  model?: string;
  page: number;
  promptVersion?: string;
  search?: string;
  status: LibraryLessonStatus;
}) {
  "use cache: private";

  const {
    lessons,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) =>
      listLibraryLessons({ limit, model, offset, promptVersion, search, status }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={emptyListLabel({ noun: "lessons", search })}
        isEmpty={lessons.length === 0}
      >
        {lessons.map((lesson) => (
          <LessonRow key={lesson.id} lesson={lesson} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/lessons"
        limit={limit}
        page={shownPage}
        queryParams={{ model, promptVersion, status: status === "all" ? undefined : status }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function LibraryLessonListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
