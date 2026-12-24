export const TEXT = 14;
const WEIGHT = { plain: 500, strong: 700 };
/** The most a letter takes, on average, so a name is never wider than the room it was given. */
export const LETTER = 8;
export const LINE = 18;

/** Hatched, not gray: an office laser prints gray as dots, and a copy of a copy loses them. */
export function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern
        height="6"
        id={id}
        patternTransform="rotate(45)"
        patternUnits="userSpaceOnUse"
        width="6"
      >
        <line stroke="currentColor" strokeWidth="2.4" x1="0" x2="0" y1="0" y2="6" />
      </pattern>
    </defs>
  );
}

export function Drawing({
  children,
  height,
  label,
  width,
}: {
  children: React.ReactNode;
  height: number;
  label: string;
  width: number;
}) {
  return (
    <svg
      aria-label={label}
      data-slot="class-figure"
      fill="none"
      fontSize={TEXT}
      role="img"
      stroke="currentColor"
      style={{ maxWidth: width }}
      viewBox={`0 0 ${width} ${height}`}
    >
      {children}
    </svg>
  );
}

export function Word({
  anchor = "middle",
  children,
  isStrong = false,
  x,
  y,
}: {
  anchor?: "middle" | "start";
  children: React.ReactNode;
  isStrong?: boolean;
  x: number;
  y: number;
}) {
  return (
    <text
      fill="currentColor"
      fontWeight={isStrong ? WEIGHT.strong : WEIGHT.plain}
      stroke="none"
      textAnchor={anchor}
      x={x}
      y={y}
    >
      {children}
    </text>
  );
}

export const toWidth = (text: string) => text.length * LETTER;

/** A name in as many lines as it needs. A label that loses its end can lose the number a student works with. */
export function toLines({ text, width }: { text: string; width: number }): string[] {
  const lines: string[] = [];

  for (const word of text.split(/\s+/u)) {
    const longer = `${lines.at(-1) ?? ""} ${word}`.trim();

    if (lines.length > 0 && toWidth(longer) <= width) {
      lines.splice(-1, 1, longer);
    } else {
      lines.push(word);
    }
  }

  return lines;
}
