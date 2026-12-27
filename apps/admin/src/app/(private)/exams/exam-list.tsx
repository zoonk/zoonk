import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listExams } from "@/data/exams/list-exams";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { ExamRow } from "./exam-row";

const columns: AdminTableColumn[] = [
  { label: "Exam", twoLines: true },
  { label: "Country", phone: "hide", size: "wide" },
  { align: "right", label: "Exam date", phone: "fact" },
  { align: "right", label: "Goals", phone: "fact" },
  { align: "right", label: "Next check", phone: "hide", size: "text" },
  { align: "right", label: "", phone: "hide", size: "wide" },
];

export async function ExamList({ searchParams }: Pick<PageProps<"/exams">, "searchParams">) {
  const { limit, page, search } = parseSearchParams(await searchParams);

  const {
    exams,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listExams({ limit, offset, search }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={emptyListLabel({ noun: "exams", search })}
        isEmpty={exams.length === 0}
      >
        {exams.map((exam) => (
          <ExamRow exam={exam} key={exam.id} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/exams"
        limit={limit}
        page={shownPage}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function ExamListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
