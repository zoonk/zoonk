import { type DocumentProps, PrintDocument } from "../print-document";
import { type School, SchoolHeader } from "../school-header";

/** The right letters of every version on one page, for whoever checks by hand. */
export function TestKey({
  details,
  school,
  title,
  versions,
  ...document
}: DocumentProps & {
  details: string[];
  school: School;
  title: string;
  /** A row for each question of each version, with a dash for one a person reads. */
  versions: { answers: string[]; name: string }[];
}) {
  return (
    <PrintDocument {...document} footer={title} kind="test-key">
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <div data-slot="key-versions">
        {versions.map(({ answers, name }) => (
          <section key={name}>
            <h2>{name}</h2>
            <ol>
              {answers.map((answer, index) => (
                <li key={`${name}-${index + 1}`}>
                  <b>{index + 1}</b>
                  <span>{answer}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </PrintDocument>
  );
}
