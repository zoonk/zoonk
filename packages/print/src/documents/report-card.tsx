import { type DocumentProps, PrintDocument } from "../print-document";
import { type School, SchoolHeader } from "../school-header";

type ReportCardProps = DocumentProps & {
  /** The first names the rows, such as "Subject". */
  columns: { isResult?: boolean; label: string }[];
  comments: { from: string; text: string }[];
  details: string[];
  /** What isn't a subject's, such as attendance or the mark to pass. */
  facts: { label: string; value: string }[];
  /** One sentence the place asks for, such as how to talk about the report. */
  note?: string | null;
  rows: { label: string; values: string[] }[];
  school: School;
  signatures: string[];
  student: string;
};

export function ReportCard({
  columns,
  comments,
  details,
  facts,
  note = null,
  rows,
  school,
  signatures,
  student,
  ...document
}: ReportCardProps) {
  return (
    <PrintDocument
      {...document}
      footer={[student, ...details, school.name].join(" · ")}
      kind="report-card"
    >
      <SchoolHeader details={details} school={school} />
      <h1>{student}</h1>
      {rows.length > 0 && (
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.label} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {row.values.map((value, index) => (
                  <td
                    data-result={columns[index + 1]?.isResult ? "" : undefined}
                    key={columns[index + 1]?.label}
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {facts.length > 0 && (
        <ul data-slot="facts">
          {facts.map(({ label, value }) => (
            <li key={label}>
              <span>{label}</span> <strong>{value}</strong>
            </li>
          ))}
        </ul>
      )}
      {comments.map(({ from, text }) => (
        <section key={from}>
          <h2>{from}</h2>
          <p>{text}</p>
        </section>
      ))}
      {note && <p data-slot="note">{note}</p>}
      <p data-slot="signatures">
        {signatures.map((signature) => (
          <span key={signature}>{signature}</span>
        ))}
      </p>
    </PrintDocument>
  );
}
