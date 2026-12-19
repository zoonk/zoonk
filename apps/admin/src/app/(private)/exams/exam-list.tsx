import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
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
];

export async function ExamList({ searchParams }: Pick<PageProps<"/exams">, "searchParams">) {
  const { limit, page } = parseSearchParams(await searchParams);

  return <CachedExamList limit={limit} page={page} />;
}

async function CachedExamList({ limit, page }: { limit: number; page: number }) {
  "use cache: private";

  const {
    exams,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({ limit, load: ({ offset }) => listExams({ limit, offset }), page });

  return (
    <>
      <AdminTableColumns columns={columns} emptyLabel="No exams yet." isEmpty={exams.length === 0}>
        {exams.map((exam) => (
          <ExamRow exam={exam} key={exam.id} />
        ))}
      </AdminTableColumns>

      <AdminPagination basePath="/exams" limit={limit} page={shownPage} totalPages={totalPages} />
    </>
  );
}

export function ExamListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
