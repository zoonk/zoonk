import { type DocumentProps, PrintDocument } from "../print-document";
import { type School, SchoolHeader } from "../school-header";

type NoticeProps = DocumentProps & {
  /** Such as the student's class and the day. */
  details: string[];
  facts: { label: string; value: string }[];
  law: string;
  school: School;
  sections: { lines: string[]; title: string }[];
  /** Who signs it. */
  signs: string;
  student: string;
  title: string;
  to: string;
};

/** A letter the school owes somebody outside it about one student, to sign and take. */
export function Notice({
  details,
  facts,
  law,
  school,
  sections,
  signs,
  student,
  title,
  to,
  ...document
}: NoticeProps) {
  return (
    <PrintDocument {...document} footer={[title, student, school.name].join(" · ")} kind="notice">
      <SchoolHeader details={[title]} school={school} />
      <h1>{to}</h1>
      <p>
        <strong>{student}</strong>
        {details.length > 0 && ` · ${details.join(" · ")}`}
      </p>
      <ul data-slot="facts">
        {facts.map(({ label, value }) => (
          <li key={label}>
            <span>{label}</span> <strong>{value}</strong>
          </li>
        ))}
      </ul>
      {sections
        .filter(({ lines }) => lines.length > 0)
        .map(({ lines, title: heading }) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
        ))}
      <p data-slot="note">{law}</p>
      <p data-slot="signatures">
        <span>{signs}</span>
      </p>
    </PrintDocument>
  );
}
