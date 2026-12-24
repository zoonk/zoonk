import { PAPERS } from "../paper";
import { type DocumentProps, PrintDocument } from "../print-document";

/** Millimeters from the card's own top left corner, the numbers whoever reads the card uses. */
type CardDrawing = {
  /** SVG path data of the card's edge, its cut corner included. */
  cut: string;
  height: number;
  shapes: readonly (
    | { ink: "black" | "gray"; kind: "fill"; path: string }
    | { ink: "black" | "gray"; kind: "line"; path: string; width: number }
    | {
        ink: "black" | "gray";
        kind: "text";
        size: number;
        text: string;
        turn: number;
        x: number;
        y: number;
      }
  )[];
  width: number;
};

const CUT_WIDTH = 0.25;
/** A capital letter's part of its font's size. */
const CAPITAL_SHARE = 0.7;

function CardShape({ shape }: { shape: CardDrawing["shapes"][number] }) {
  if (shape.kind === "text") {
    const { ink, size, text, turn, x, y } = shape;

    return (
      <text
        data-ink={ink}
        dominantBaseline="central"
        fontSize={size / CAPITAL_SHARE}
        textAnchor="middle"
        transform={`rotate(${turn} ${x} ${y})`}
        x={x}
        y={y}
      >
        {text}
      </text>
    );
  }

  return shape.kind === "line" ? (
    <path d={shape.path} data-ink={shape.ink} fill="none" strokeWidth={shape.width} />
  ) : (
    <path d={shape.path} data-ink={shape.ink} />
  );
}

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
              <CardShape key={shape.kind === "text" ? shape.text : shape.path} shape={shape} />
            ))}
          </svg>
          <h2>{name}</h2>
          <p>{note}</p>
        </section>
      ))}
    </PrintDocument>
  );
}
