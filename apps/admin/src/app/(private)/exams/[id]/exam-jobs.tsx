import { AdminCheckDate } from "@/components/admin-check-date";
import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminSection } from "@/components/admin-section";
import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableCount,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { type AdminExam } from "@/data/exams/get-exam";
import { languageName } from "@/lib/language-filter";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { TableCell } from "@zoonk/ui/components/table";
import { formatExamDate } from "../_utils/format-exam-date";

const COLUMNS: AdminTableColumn[] = [
  { label: "Job", twoLines: true },
  { label: "Official notice", phone: "hide", size: "long" },
  { align: "right", label: "Exam date", phone: "fact" },
  { align: "right", label: "Goals", phone: "fact" },
  { align: "right", label: "Next check", phone: "hide", size: "text" },
];

/** What its notices were read for. An exam taken by phase or paper lists those the same way. */
export function ExamJobs({ exam }: { exam: AdminExam }) {
  const isInLanguages = new Set(exam.readings.map(({ language }) => language)).size > 1;

  return (
    <AdminSection title="Jobs">
      <AdminTableColumns columns={COLUMNS} emptyLabel="" isEmpty={false}>
        {exam.readings.map((job) => (
          <AdminTableRow key={job.id}>
            <AdminNameCell
              href={`/exams/jobs/${job.id}`}
              note={
                <FactSegments facts={[job.board, isInLanguages && languageName(job.language)]} />
              }
              title={job.role ?? exam.name}
            />
            <TableCell className="whitespace-normal">
              <span className="line-clamp-2">
                {job.source ? (job.source.title ?? "Private upload") : "—"}
              </span>
            </TableCell>
            <TableCell className="text-right">{formatExamDate(job.examDate)}</TableCell>
            <AdminTableCount count={job.goals} one="goal" />
            <TableCell>
              <AdminCheckDate date={job.nextCheckAt} emptyLabel="—" kind="next-check" />
            </TableCell>
          </AdminTableRow>
        ))}
      </AdminTableColumns>
    </AdminSection>
  );
}
