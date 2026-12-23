import { type DocumentProps, PrintDocument } from "../print-document";
import { type SpeakMath } from "../print-text";
import { type Question, Questions } from "../questions";
import { type School, SchoolHeader } from "../school-header";

type TestPaperProps = DocumentProps & {
  details: string[];
  questions: Question[];
  school: School;
  speakMath: SpeakMath;
  student: string;
  title: string;
};

export function TestPaper({
  details,
  questions,
  school,
  speakMath,
  student,
  title,
  ...document
}: TestPaperProps) {
  return (
    <PrintDocument {...document} footer={`${title} · ${student}`} kind="test-paper">
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <p data-slot="person">{student}</p>
      <Questions questions={questions} speakMath={speakMath} />
    </PrintDocument>
  );
}
