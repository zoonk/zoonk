import { drawCard } from "@zoonk/paper-scan/draw-card";
import { useExtracted } from "next-intl";
import { useId } from "react";

const SIDE = 100;
const EXAMPLE = 7;
const THUMB = 13;
/** Where a thumb's middle is from each side. */
const THUMB_IN = 4;

/** A real card held by its lower corners, turned so each letter is up once: the side that's up is the answer. */
export function HoldCard() {
  const t = useExtracted();
  const clip = useId();
  const { cut, shapes } = drawCard({ number: EXAMPLE, side: SIDE });
  const [mark] = shapes;

  const turns = [
    { letter: "A", turn: 0 },
    { letter: "B", turn: -90 },
    { letter: "C", turn: 180 },
    { letter: "D", turn: 90 },
  ];

  return (
    <div
      aria-label={t(
        "A card held up in four ways. The letter at the top is the answer: A, B, C or D.",
      )}
      className="grid grid-cols-4 gap-3"
      role="img"
    >
      {turns.map(({ letter, turn }) => (
        <span className="flex flex-col items-center gap-2" key={letter}>
          <span aria-hidden="true" className="text-lg leading-none font-semibold">
            {letter}
          </span>
          <svg aria-hidden="true" className="w-full max-w-24" viewBox="-8 -4 116 124">
            <defs>
              <clipPath id={`${clip}-${letter}`}>
                <path d={cut} />
              </clipPath>
            </defs>
            <g transform={`rotate(${turn} ${SIDE / 2} ${SIDE / 2})`}>
              <path className="stroke-border fill-white" d={cut} strokeWidth="1.5" />
              {mark?.kind === "fill" && <path className="fill-black" d={mark.path} />}
            </g>
            {[THUMB_IN, SIDE - THUMB_IN].map((x) => (
              <rect
                className="fill-muted-foreground stroke-background"
                height="30"
                key={x}
                rx={THUMB / 2}
                strokeWidth="2"
                width={THUMB}
                x={x - THUMB / 2}
                y="86"
              />
            ))}
          </svg>
        </span>
      ))}
    </div>
  );
}
