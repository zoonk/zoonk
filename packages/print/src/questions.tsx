import { PrintText, type SpeakMath } from "./print-text";

export type Question = {
  choices?: string[];
  /** A chart, a map or a figure, drawn by whoever prints it. */
  drawing?: React.ReactNode;
  /** Millimeters of empty paper to draw on. */
  drawingRoom?: number;
  /** Squares to draw on instead of a blank box. */
  drawsOnSquares?: boolean;
  figure?: {
    /** What it shows, for someone who can't see it. */
    alt: string;
    /** A data URL, or an address the page has loaded before it prints. */
    src: string;
    /** Millimeters. */
    width: number;
  };
  /** Smaller questions under it, each with a few answers to tick or room to write. */
  items?: { lines?: number; options: string[]; text: string }[];
  /** Ruled lines to write on. */
  lines?: number;
  text: string;
};

const FIRST_LETTER = 65;
const MANY_CHOICES = 5;

export function toChoiceLetter(index: number): string {
  return String.fromCodePoint(FIRST_LETTER + index);
}

function Choices({ choices, speakMath }: { choices: string[]; speakMath: SpeakMath }) {
  return (
    <ol data-many={choices.length >= MANY_CHOICES ? "" : undefined} data-slot="choices">
      {choices.map((choice, index) => (
        <li key={choice}>
          <b>{toChoiceLetter(index)}</b>
          <span>
            <PrintText speakMath={speakMath} text={choice} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function Lines({ count }: { count: number }) {
  return Array.from({ length: count }, (_, line) => (
    <div aria-hidden="true" data-slot="writing-line" key={line} />
  ));
}

function Items({
  items,
  speakMath,
}: {
  items: NonNullable<Question["items"]>;
  speakMath: SpeakMath;
}) {
  return (
    <ol data-numbered={items.length > 1 || undefined} data-slot="question-items">
      {items.map(({ lines = 0, options, text }) => (
        <li key={text}>
          <p>
            <PrintText speakMath={speakMath} text={text} />
          </p>
          {options.length > 0 && (
            <ul data-slot="tick-list">
              {options.map((option) => (
                <li key={option}>
                  <PrintText speakMath={speakMath} text={option} />
                </li>
              ))}
            </ul>
          )}
          <Lines count={lines} />
        </li>
      ))}
    </ol>
  );
}

export function Questions({
  lineAfter,
  questions,
  speakMath,
}: {
  /** How many come before a line across the page, such as what a class does together. */
  lineAfter?: number;
  questions: Question[];
  speakMath: SpeakMath;
}) {
  return (
    <ol data-slot="questions">
      {questions.map(
        (
          { choices, drawing, drawingRoom, drawsOnSquares, figure, items, lines = 0, text },
          index,
        ) => (
          <li data-after-line={index === lineAfter || undefined} key={text}>
            <b>{index + 1}</b>
            <div>
              <p>
                <PrintText speakMath={speakMath} text={text} />
              </p>
              {figure && (
                // oxlint-disable-next-line next/no-img-element -- Paper has no image service.
                <img alt={figure.alt} src={figure.src} style={{ width: `${figure.width}mm` }} />
              )}
              {drawing && <div data-slot="print-drawing">{drawing}</div>}
              {items && <Items items={items} speakMath={speakMath} />}
              {choices && <Choices choices={choices} speakMath={speakMath} />}
              {drawingRoom && (
                <div
                  data-slot="drawing-room"
                  data-squares={drawsOnSquares || undefined}
                  style={{ height: `${drawingRoom}mm` }}
                />
              )}
              <Lines count={lines} />
            </div>
          </li>
        ),
      )}
    </ol>
  );
}
