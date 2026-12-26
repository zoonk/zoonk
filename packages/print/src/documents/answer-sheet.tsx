import { Fragment } from "react";
import { type Drawing, DrawnShapeView, toShapeKey } from "../drawn-shape";
import { type DocumentProps, PrintDocument } from "../print-document";
import { type School } from "../school-header";

type AnswerSheetProps = DocumentProps & {
  /** What the bubbles are, for someone who can't see them. */
  alt: string;
  details: string[];
  /** From `drawSheet` of `@zoonk/paper-scan`. */
  drawing: Drawing;
  school: School;
  student: string;
  /** Where the name goes, clear of everything the camera looks for. */
  words: { height: number; width: number; x: number; y: number };
};

/** The page a camera reads: the shapes land where their millimeters say, whatever the words do. */
export function AnswerSheet({
  alt,
  details,
  drawing: { height, shapes, width },
  school,
  student,
  words,
  ...document
}: AnswerSheetProps) {
  return (
    <PrintDocument {...document} footer={null} kind="answer-sheet">
      <div
        data-slot="sheet-words"
        style={{
          height: `${words.height}mm`,
          left: `${words.x}mm`,
          top: `${words.y}mm`,
          width: `${words.width}mm`,
        }}
      >
        <h1>{student}</h1>
        <p>
          {[school.name, ...details].map((fact, index) => (
            <Fragment key={fact}>
              {index > 0 && " · "}
              <span>{fact}</span>
            </Fragment>
          ))}
        </p>
      </div>
      <svg
        aria-label={alt}
        role="img"
        style={{ height: `${height}mm`, width: `${width}mm` }}
        viewBox={`0 0 ${width} ${height}`}
      >
        {shapes.map((shape) => (
          <DrawnShapeView key={toShapeKey(shape)} shape={shape} />
        ))}
      </svg>
    </PrintDocument>
  );
}
