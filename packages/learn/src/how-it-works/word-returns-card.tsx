import { WORD_INTERVAL_DAYS } from "@zoonk/core/language/words/word-intervals";
import { useExtracted } from "next-intl";
import { WordPill, useFirstWords } from "./word-cards";

const SHOWN_RETURNS = 5;
const FLOOR = 76;
/** Where each return lands: further apart each time, as the days between them are. */
const LANDINGS = [24, 58, 100, 156, 232] as const;
const START = 4;

function hop(from: number, to: number): string {
  const middle = (from + to) / 2;
  const top = FLOOR - 14 - (to - from) * 0.62;
  return `M${from} ${FLOOR}Q${middle} ${top} ${to} ${FLOOR}`;
}

/** When a word comes back, on a line of days. */
function WordReturns() {
  const t = useExtracted();
  const days = WORD_INTERVAL_DAYS.slice(0, SHOWN_RETURNS);

  return (
    <svg className="w-full" viewBox="0 24 252 93">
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
          <circle cx={x} cy={FLOOR} fill="var(--success)" r="6" />
          <text
            className="fill-foreground"
            fontSize="13"
            fontWeight="600"
            textAnchor="middle"
            x={x}
            y={FLOOR + 24}
          >
            {days[index]}
          </text>
        </g>
      ))}
      <text
        className="fill-muted-foreground"
        fontSize="11"
        fontWeight="500"
        textAnchor="middle"
        x={LANDINGS.at(-1)}
        y={FLOOR + 39}
      >
        {t({
          description:
            "The unit under the numbers 1, 3, 7, 14 and 30, on a drawing of how many days later a word returns each time.",
          message: "days",
        })}
      </text>
    </svg>
  );
}

export function WordReturnsCard() {
  const [word = ""] = useFirstWords();

  return (
    <div className="flex flex-col items-center gap-5 p-4">
      <WordPill className="bg-muted">{word}</WordPill>
      <WordReturns />
    </div>
  );
}
