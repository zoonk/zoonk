export type DrawnShape =
  | { ink: "black" | "gray"; kind: "fill"; path: string }
  | { ink: "black" | "gray"; kind: "line"; path: string; width: number }
  | {
      ink: "black" | "gray";
      kind: "text";
      /** The height of a capital letter. */
      size: number;
      text: string;
      turn: number;
      /** The middle of the text. */
      x: number;
      y: number;
    };

/** Millimeters from the drawing's own top left corner, the numbers whatever reads it uses. */
export type Drawing = { height: number; shapes: readonly DrawnShape[]; width: number };

/** A capital letter's part of its font's size. */
const CAPITAL_SHARE = 0.7;

/** Part of a card or a sheet a camera reads. Gray prints fainter than a pencil, so nobody's letter reads as a mark. */
export function DrawnShapeView({ shape }: { shape: DrawnShape }) {
  if (shape.kind === "text") {
    const { ink, size, text, turn, x, y } = shape;

    return (
      <text
        data-ink={ink}
        dominantBaseline="central"
        fontSize={size / CAPITAL_SHARE}
        textAnchor="middle"
        transform={turn === 0 ? undefined : `rotate(${turn} ${x} ${y})`}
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

export function toShapeKey(shape: DrawnShape): string {
  return shape.kind === "text" ? `${shape.text}:${shape.x}:${shape.y}` : shape.path;
}
