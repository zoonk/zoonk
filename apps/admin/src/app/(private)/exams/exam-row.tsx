import { AdminCheckDate } from "@/components/admin-check-date";
import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableCount } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { type ListedExam } from "@/data/exams/list-exams";
import { countryName } from "@/lib/country-name";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { formatExamDate } from "./_utils/format-exam-date";
import { ExamPageAction } from "./exam-page-action";

export function ExamRow({ exam }: { exam: ListedExam }) {
  const [only, ...others] = exam.readingIds;

  return (
    <AdminTableRow>
      <AdminNameCell
        href={only && others.length === 0 ? `/exams/jobs/${only}` : `/exams/${exam.id}`}
        note={[exam.jobs.join(", "), exam.boards.join(", ")].filter(Boolean).join(FACT_SEPARATOR)}
        title={exam.name}
      />
      <TableCell>{countryName(exam.country)}</TableCell>
      <TableCell className="text-right">{formatExamDate(exam.examDate)}</TableCell>
      <AdminTableCount count={exam.totals.goals} one="goal" />
      <TableCell>
        <AdminCheckDate date={exam.nextCheckAt} emptyLabel="—" kind="next-check" />
      </TableCell>
      <TableCell>
        <ExamPageAction exam={exam} />
      </TableCell>
    </AdminTableRow>
  );
}
