import { type DocumentProps, PrintDocument } from "../print-document";
import { type School, SchoolHeader } from "../school-header";

type MinutesProps = DocumentProps & {
  /** What was decided about each person, in order. */
  decisions: { decision: string; facts: string; name: string; reason: string }[];
  /** Such as the class and the day. */
  details: string[];
  present: string[];
  school: School;
  title: string;
  words: { present: string; reason: string };
};

/** What people who sat together decided, with who was there and why, to sign and keep. */
export function Minutes({
  decisions,
  details,
  present,
  school,
  title,
  words,
  ...document
}: MinutesProps) {
  return (
    <PrintDocument
      {...document}
      footer={[title, ...details, school.name].join(" · ")}
      kind="minutes"
    >
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <section>
        <h2>{words.present}</h2>
        <p>{present.join(", ")}</p>
      </section>
      {decisions.map(({ decision, facts, name, reason }) => (
        <section key={name}>
          <h2>{name}</h2>
          <p>
            <strong>{decision}</strong>
            {facts && ` · ${facts}`}
          </p>
          <p>{`${words.reason}: ${reason}`}</p>
        </section>
      ))}
      <p data-slot="signatures">
        {present.map((person) => (
          <span key={person}>{person}</span>
        ))}
      </p>
    </PrintDocument>
  );
}
