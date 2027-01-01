import { WORD_INTERVAL_DAYS } from "@zoonk/core/language/words/word-intervals";
import { useExtracted } from "next-intl";
import { PaperDesk, Scribble } from "./paper-desk";

const LIST = [62, 48, 70, 40, 56, 66, 44] as const;
/** How much of each written word is still there by the week's end. */
const LEFT = [0.9, 0.62, 0.42, 0.28, 0.18, 0.1, 0.06] as const;

const SHOWN_RETURNS = 5;
const FLOOR = 76;
/** Where each return lands: further apart each time, as the days between them are. */
const LANDINGS = [24, 58, 100, 156, 232] as const;
const START = 4;

function FadingPaper() {
  return (
    <div>
      {LIST.map((width, index) => (
        <span
          className="flex h-[1.75em] items-center"
          key={width}
          style={{ opacity: LEFT[index] }}
        >
          <Scribble className="opacity-90" width={width} />
        </span>
      ))}
    </div>
  );
}

function hop(from: number, to: number): string {
  const middle = (from + to) / 2;
  const top = FLOOR - 14 - (to - from) * 0.62;
  return `M${from} ${FLOOR}Q${middle} ${top} ${to} ${FLOOR}`;
}

/** Words that fade from a list, and one that returns further apart each time it's known. */
export function WordsPicture({
  className,
  turned = true,
}: {
  className?: string;
  turned?: boolean;
}) {
  const t = useExtracted();
  const days = WORD_INTERVAL_DAYS.slice(0, SHOWN_RETURNS);

  return (
    <PaperDesk
      card={
        turned && (
          <svg className="m-auto w-full px-[1em]" viewBox="0 0 252 120">
            <line
              className="stroke-foreground/15"
              strokeWidth="1.5"
              x1="0"
              x2="252"
              y1={FLOOR}
              y2={FLOOR}
            />
            {LANDINGS.map((x, index) => (
              <g key={x}>
                <path
                  className="stroke-foreground/35"
                  d={hop(LANDINGS[index - 1] ?? START, x)}
                  fill="none"
                  strokeDasharray="0.5 4.5"
                  strokeLinecap="round"
                  strokeWidth="2.25"
                />
                <circle className="fill-success" cx={x} cy={FLOOR} r="6" />
                <text
                  className="fill-foreground text-[13px] font-semibold"
                  textAnchor="middle"
                  x={x}
                  y={FLOOR + 24}
                >
                  {days[index]}
                </text>
              </g>
            ))}
            <text
              className="fill-muted-foreground text-[11px] font-medium"
              textAnchor="middle"
              x={LANDINGS[LANDINGS.length - 1]}
              y={FLOOR + 39}
            >
              {t({
                description:
                  "The unit under the numbers 1, 3, 7, 14 and 30, on a drawing of how many days later a word returns each time.",
                message: "days",
              })}
            </text>
          </svg>
        )
      }
      className={className}
    >
      <FadingPaper />
    </PaperDesk>
  );
}
