import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listLessonQuestions } from "@/data/questions/list-lesson-questions";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import {
  getQuestionListQueryParams,
  parseQuestionListFilters,
} from "./_utils/question-list-params";
import { QuestionRow } from "./question-row";

const QUESTION_COLUMNS: AdminTableColumn[] = [
  { label: "Question", twoLines: true },
  { label: "Who", phone: "hide", size: "text", twoLines: true },
  { label: "Where", phone: "hide", size: "long", twoLines: true },
  { align: "right", label: "Asked", phone: "fact" },
];

export async function QuestionList({
  searchParams,
}: {
  searchParams: PageProps<"/questions">["searchParams"];
}) {
  const params = await searchParams;
  const { page, limit, search } = parseSearchParams(params);
  const { includeExcluded } = parseQuestionListFilters(params);

  return (
    <CachedQuestionList
      includeExcluded={includeExcluded}
      limit={limit}
      page={page}
      search={search}
    />
  );
}

async function CachedQuestionList({
  includeExcluded,
  limit,
  page,
  search,
}: {
  includeExcluded: boolean;
  limit: number;
  page: number;
  search?: string;
}) {
  "use cache: private";

  const {
    questions,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listLessonQuestions({ includeExcluded, limit, offset, search }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={QUESTION_COLUMNS}
        emptyLabel={
          includeExcluded
            ? emptyListLabel({ noun: "questions", search })
            : `${emptyListLabel({ noun: "questions", search })} People excluded from analytics are hidden.`
        }
        isEmpty={questions.length === 0}
      >
        {questions.map((question) => (
          <QuestionRow key={question.id} question={question} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/questions"
        limit={limit}
        page={shownPage}
        queryParams={getQuestionListQueryParams({ includeExcluded })}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function QuestionListSkeleton() {
  return <AdminTableColumnsSkeleton columns={QUESTION_COLUMNS} />;
}
