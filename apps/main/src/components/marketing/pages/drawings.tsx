import { type Placed, placeStyle } from "@zoonk/ui/components/poster";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { CheckIcon, XIcon } from "lucide-react";
import { type ReactNode } from "react";
import { ArtImage } from "../poster-art";

/** A chat bubble as big as a headline's words. `at`'s width is the most it takes. */
export function Bubble({
  children,
  mine,
  ...placed
}: Placed & { children: ReactNode; mine?: boolean }) {
  return (
    <p className="st-bubble st-card" data-mine={mine || undefined} style={placeStyle(placed)}>
      {children}
    </p>
  );
}

const CV_JOBS = ["first", "second", "third"] as const;

/** Somebody's CV on paper: lines for words, so it reads the same in every language. */
export function CvSheet(placed: Placed) {
  return (
    <div aria-hidden="true" className="st-figure st-cv st-card" style={placeStyle(placed)}>
      <span data-part="name" />
      <span data-part="contact" />
      {CV_JOBS.map((job) => (
        <div key={job}>
          <span data-part="job" />
          <span data-part="line" />
          <span data-part="line" />
        </div>
      ))}
    </div>
  );
}

/** A miss or a right answer, stuck on what lies under it. */
export function Mark({ kind, ...placed }: Placed & { kind: "miss" | "right" }) {
  const Icon = kind === "right" ? CheckIcon : XIcon;

  return (
    <span
      aria-hidden="true"
      className="st-figure st-mark"
      data-kind={kind}
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    >
      <Icon />
    </span>
  );
}

/** Two hops from left to right: what was missed comes back, then comes back again. */
export function Hops(placed: Placed) {
  return (
    <svg
      aria-hidden="true"
      className="st-figure st-line-art"
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
      viewBox="0 0 1000 200"
    >
      <path d="M10 190C90 20 260 20 340 190" data-dashed />
      <path d="M560 190C660 -40 890 -40 990 190" data-dashed />
    </svg>
  );
}

const STAGE_LESSONS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const LESSONS_DONE = 7;

/** A stage's lessons in a row, most of them done, and who waits at the end. */
export function LessonTrack() {
  return (
    <div aria-hidden="true" className="st-track">
      {STAGE_LESSONS.map((lesson, index) => (
        <i data-done={index < LESSONS_DONE || undefined} key={lesson} />
      ))}
      <ArtImage art={{ cast: "trickster-sly" }} />
    </div>
  );
}

const STEP = { gap: 10, height: 460, rise: 44, width: 190 };
const KNOWN_STEPS = 4;
const STEPS = ["a", "b", "c", "d", "e", "f", "g"] as const;

/** A staircase whose first steps are already climbed: the filled one is where the learner starts. */
export function KnownSteps(placed: Placed) {
  return (
    <svg
      aria-hidden="true"
      className="st-figure st-steps st-card"
      style={placeStyle(placed)}
      viewBox="0 0 1400 520"
    >
      {STEPS.map((step, index) => {
        const x = 5 + index * (STEP.width + STEP.gap);
        const y = 330 - index * STEP.rise;

        return (
          <g
            data-known={index < KNOWN_STEPS || undefined}
            data-start={index === KNOWN_STEPS || undefined}
            key={step}
          >
            <rect height={STEP.height} rx="30" width={STEP.width} x={x} y={y} />
            {index < KNOWN_STEPS && <path d={`M${x + 70} ${y + 66}l18 19 34 -40`} />}
          </g>
        );
      })}
    </svg>
  );
}

const MEMORY =
  "M0 60C50 190 90 250 150 280L150 60C230 170 330 220 440 245L440 60C580 130 720 165 880 185L880 60C1060 100 1240 118 1440 128";

/** How a memory fades, and how each review lifts it back and makes it last longer. */
export function MemoryCurve(placed: Placed) {
  return (
    <svg
      aria-hidden="true"
      className="st-figure st-memory st-card"
      style={placeStyle(placed)}
      viewBox="0 0 1440 520"
    >
      <path d={`${MEMORY}V520H0Z`} data-fill />
      <path d={MEMORY} data-line />
      <circle cx="150" cy="60" r="17" />
      <circle cx="440" cy="60" r="17" />
      <circle cx="880" cy="60" r="17" />
    </svg>
  );
}

const TICKS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const;

/** A clock at seven, the time in the reminder that lies on it. */
export function Clock(placed: Placed) {
  return (
    <svg
      aria-hidden="true"
      className="st-figure st-clock st-card"
      style={placeStyle(placed)}
      viewBox="0 0 600 600"
    >
      <circle cx="300" cy="300" data-face r="296" />
      {TICKS.map((turn) => (
        <line
          data-tick
          key={turn}
          transform={`rotate(${turn} 300 300)`}
          x1="300"
          x2="300"
          y1="34"
          y2={turn % 90 === 0 ? "72" : "54"}
        />
      ))}
      <line data-hand x1="300" x2="300" y1="300" y2="104" />
      <line data-hand transform="rotate(210 300 300)" x1="300" x2="300" y1="300" y2="170" />
      <circle cx="300" cy="300" data-pin r="20" />
    </svg>
  );
}

/** An essay's page, one sentence of it marked to work on. */
export function EssayPage(placed: Placed) {
  return (
    <div
      aria-hidden="true"
      className="st-figure st-paper st-card"
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    >
      <svg viewBox="0 0 300 400">
        <path d="M34 50H170" />
        <path d="M34 92H266M34 122H258M34 152H266M34 182H120" />
        <path d="M34 224H262M34 254H266M34 284H200" />
        <path d="M34 326H266M34 356H150" />
        <path d="M34 272q9 -12 18 0t18 0t18 0t18 0t18 0t18 0t18 0t18 0" data-fix />
      </svg>
    </div>
  );
}

/** A file someone gives Zoonk, by its kind. */
export function FileSheet({
  color,
  kind,
  ...placed
}: Placed & { color: string; kind: "DOC" | "JPG" | "PDF" | "PPT" }) {
  const style: CSSPropertiesWithVariables = { ...placeStyle(placed), "--st-file": color };

  return (
    <div
      aria-hidden="true"
      className="st-figure st-paper st-card"
      data-no-phone={placed.phone ? undefined : true}
      style={style}
    >
      <svg viewBox="0 0 300 400">
        <path d="M34 150H266M34 186H252M34 222H266M34 258H214M34 294H258M34 330H160" />
      </svg>
      <span className="st-file-kind">{kind}</span>
    </div>
  );
}
