import { type Drawing, DrawnShapeView, toShapeKey } from "../drawn-shape";
import { PAPERS } from "../paper";
import { type DocumentProps, PrintDocument } from "../print-document";

/** `cut` is SVG path data of the card's edge, its cut corner included. */
type CardDrawing = Drawing & { cut: string };

const CUT_WIDTH = 0.25;

/**
 * Cards a whole class holds up, one a page and as large as the paper takes, which is what a phone reads from
 * the last row. Under each, outside the cut, whose it is.
 */
export function AnswerCards({
  cards,
  title,
  ...document
}: DocumentProps & {
  cards: readonly { drawing: CardDrawing; id: string; name: string; note: string }[];
  title: string;
}) {
  const { width } = PAPERS[document.paper];

  return (
    <PrintDocument {...document} footer={null} kind="answer-cards">
      <h1 data-slot="hidden-title">{title}</h1>
      {cards.map(({ drawing, id, name, note }) => (
        <section key={id}>
          <svg
            aria-label={note}
            role="img"
            style={{
              height: `${drawing.height}mm`,
              marginInline: `${(width - drawing.width) / 2}mm`,
              width: `${drawing.width}mm`,
            }}
            viewBox={`0 0 ${drawing.width} ${drawing.height}`}
          >
            <path d={drawing.cut} data-slot="cut" strokeWidth={CUT_WIDTH} />
            {drawing.shapes.map((shape) => (
              <DrawnShapeView key={toShapeKey(shape)} shape={shape} />
            ))}
          </svg>
          <h2>{name}</h2>
          <p>{note}</p>
        </section>
      ))}
    </PrintDocument>
  );
}
