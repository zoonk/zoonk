import { type DocumentProps, PrintDocument } from "../print-document";
import { type SpeakMath } from "../print-text";
import { type Question, Questions } from "../questions";
import { type School, SchoolHeader } from "../school-header";
import { WriteIn } from "../write-in";

type TestPaperProps = DocumentProps & {
  details: string[];
  /** Where the answers go. */
  howTo: string;
  /** Larger print, for a student who needs it. */
  isLarge?: boolean;
  questions: Question[];
  school: School;
  speakMath: SpeakMath;
  /** Null leaves a line to write a name on. */
  student: string | null;
  title: string;
  /** What the line is for. */
  writeName: string;
};

export function TestPaper({
  details,
  howTo,
  isLarge = false,
  questions,
  school,
  speakMath,
  student,
  title,
  writeName,
  ...document
}: TestPaperProps) {
  return (
    <PrintDocument {...document} footer={student ? `${title} · ${student}` : title} kind="test-paper">
      <div data-large={isLarge || undefined} data-slot="test">
        <SchoolHeader details={details} school={school} />
        <h1>{title}</h1>
        {student ? (
          <p data-slot="person">{student}</p>
        ) : (
          <WriteIn fields={[writeName]} />
        )}
        <p data-slot="how-to">{howTo}</p>
        <Questions questions={questions} speakMath={speakMath} />
      </div>
    </PrintDocument>
  );
}
