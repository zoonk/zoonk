import { PAPERS } from "../paper";
import { type DocumentProps, PrintDocument } from "../print-document";
import { type School } from "../school-header";

/** Millimeters from the paper's top left corner, the numbers whoever reads the sheet uses. */
export type SheetShapes = {
  labels: { size: number; text: string; x: number; y: number }[];
  /** SVG path data drawn as a thin line, such as the empty bubbles. */
  outline: string;
  /** SVG path data filled in black, such as the corner marks and the code. */
  solid: string;
  /** Where the name goes, clear of everything the camera looks for. */
  words: { height: number; width: number; x: number; y: number };
};

type AnswerSheetProps = DocumentProps & {
  /** What the bubbles are, for someone who can't see them. */
  alt: string;
  details: string[];
  school: School;
  shapes: SheetShapes;
  student: string;
};

const OUTLINE_WIDTH = 0.25;

/** The page a camera reads: the shapes land where their millimeters say, whatever the words do. */
export function AnswerSheet({
  alt,
  details,
  school,
  shapes,
  student,
  ...document
}: AnswerSheetProps) {
  const { height, width } = PAPERS[document.paper];
  const { words } = shapes;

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
        <p>{[school.name, ...details].join(" · ")}</p>
      </div>
      <svg
        aria-label={alt}
        role="img"
        style={{ height: `${height}mm`, width: `${width}mm` }}
        viewBox={`0 0 ${width} ${height}`}
      >
        <path d={shapes.solid} />
        <path d={shapes.outline} fill="none" stroke="black" strokeWidth={OUTLINE_WIDTH} />
        {shapes.labels.map(({ size, text, x, y }) => (
          <text
            dominantBaseline="central"
            fontSize={size}
            key={`${x}-${y}`}
            textAnchor="middle"
            x={x}
            y={y}
          >
            {text}
          </text>
        ))}
      </svg>
    </PrintDocument>
  );
}
