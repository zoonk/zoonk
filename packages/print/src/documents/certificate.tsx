import { type DocumentProps, PrintDocument } from "../print-document";
import { QrCode } from "../qr-code";
import { type School } from "../school-header";

type CertificateProps = DocumentProps & {
  /** Where anyone checks it: the whole address for a phone, and the short one a person types. */
  check: { label: string; shown: string; url: string };
  course: { language: string; title: string };
  day: string;
  school: School;
  /** Whose it is, whole. */
  student: string;
  title: string;
};

/** What a school gives a student for a course they finished, to sign, hang up and check. */
export function Certificate({
  check,
  course,
  day,
  school,
  student,
  title,
  ...document
}: CertificateProps) {
  return (
    <PrintDocument {...document} footer={null} kind="certificate">
      <header>
        {/* oxlint-disable-next-line next/no-img-element -- Paper has no image service. */}
        {school.crest && <img alt="" src={school.crest} />}
        <p>
          <strong>{school.name}</strong>
        </p>
      </header>
      <main>
        <p>{title}</p>
        <h1>{student}</h1>
        <h2 lang={course.language}>{course.title}</h2>
        <p>{day}</p>
      </main>
      <footer>
        <p data-slot="signatures">
          <span>{school.name}</span>
        </p>
        <div data-slot="check">
          <QrCode text={check.url} />
          <p>
            {check.label}
            <strong>{check.shown}</strong>
          </p>
        </div>
      </footer>
    </PrintDocument>
  );
}
