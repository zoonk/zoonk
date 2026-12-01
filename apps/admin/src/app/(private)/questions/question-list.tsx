import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listLessonQuestions } from "@/data/questions/list-lesson-questions";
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
  const { page, limit, offset, search } = parseSearchParams(params);
  const { includeExcluded } = parseQuestionListFilters(params);

  return (
    <CachedQuestionList
      includeExcluded={includeExcluded}
      limit={limit}
      offset={offset}
      page={page}
      search={search}
    />
  );
}

async function CachedQuestionList({
  includeExcluded,
  limit,
  offset,
  page,
  search,
}: {
  includeExcluded: boolean;
  limit: number;
  offset: number;
  page: number;
  search?: string;
}) {
  "use cache: private";

  const { questions, total } = await listLessonQuestions({
    includeExcluded,
    limit,
    offset,
    search,
  });

  const totalPages = Math.ceil(total / limit);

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
        page={page}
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
