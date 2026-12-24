import { type DocumentProps, PrintDocument } from "../print-document";
import { PrintText, type SpeakMath } from "../print-text";
import { type Question, Questions } from "../questions";
import { type School, SchoolHeader } from "../school-header";
import { WriteIn } from "../write-in";

type WorksheetProps = DocumentProps & {
  details: string[];
  /** What each student writes in at the top, such as their name and the date. */
  fields: string[];
  /** How many a class does together, before a line across the page. */
  lineAfter?: number;
  questions: Question[];
  school: School;
  speakMath: SpeakMath;
  title: string;
};

export function Worksheet({
  details,
  fields,
  lineAfter,
  questions,
  school,
  speakMath,
  title,
  ...document
}: WorksheetProps) {
  return (
    <PrintDocument {...document} footer={`${school.name} · ${title}`} kind="worksheet">
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <WriteIn fields={fields} />
      <Questions lineAfter={lineAfter} questions={questions} speakMath={speakMath} />
    </PrintDocument>
  );
}

type AnswerKeyProps = DocumentProps & {
  answers: { answer: string; why?: string }[];
  details: string[];
  school: School;
  speakMath: SpeakMath;
  title: string;
};

function Answer({
  answer,
  speakMath,
  why,
}: {
  answer: string;
  speakMath: SpeakMath;
  why?: string;
}) {
  return (
    <div>
      <p>
        <strong>
          <PrintText speakMath={speakMath} text={answer} />
        </strong>
      </p>
      {why && (
        <p>
          <PrintText speakMath={speakMath} text={why} />
        </p>
      )}
    </div>
  );
}

/** A document of its own, so the teacher's page never comes out in the students' pile. */
export function AnswerKey({
  answers,
  details,
  school,
  speakMath,
  title,
  ...document
}: AnswerKeyProps) {
  return (
    <PrintDocument {...document} footer={`${school.name} · ${title}`} kind="answer-key">
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <ol data-slot="questions">
        {answers.map(({ answer, why }, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- An answer's place is its question's number.
          <li key={index}>
            <b>{index + 1}</b>
            <Answer answer={answer} speakMath={speakMath} why={why} />
          </li>
        ))}
      </ol>
    </PrintDocument>
  );
}
