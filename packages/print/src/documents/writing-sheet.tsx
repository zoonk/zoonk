import { type DocumentProps, PrintDocument } from "../print-document";
import { type School, SchoolHeader } from "../school-header";

type WritingSheetProps = DocumentProps & {
  details: string[];
  request: string;
  school: School;
  texts: readonly { author: string | null; text: string; title: string }[];
  title: string;
};

/** What a class is asked to write and what it reads first. They write in their own notebook. */
export function WritingSheet({
  details,
  request,
  school,
  texts,
  title,
  ...document
}: WritingSheetProps) {
  return (
    <PrintDocument {...document} footer={`${school.name} · ${title}`} kind="writing-sheet">
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <p data-slot="writing-request">{request}</p>
      {texts.map(({ author, text, title: name }) => (
        <section data-slot="writing-text" key={name}>
          <h2>{name}</h2>
          <p>{text}</p>
          {author && <p data-slot="writing-author">{author}</p>}
        </section>
      ))}
    </PrintDocument>
  );
}
