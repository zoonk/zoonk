import { PrintText, type SpeakMath } from "./print-text";

export type Question = {
  choices?: string[];
  /** A chart or a map, drawn by whoever prints it. */
  drawing?: React.ReactNode;
  /** Millimeters of empty paper to draw on. */
  drawingRoom?: number;
  figure?: {
    /** What it shows, for someone who can't see it. */
    alt: string;
    /** A data URL, or an address the page has loaded before it prints. */
    src: string;
    /** Millimeters. */
    width: number;
  };
  /** Ruled lines to write on. */
  lines?: number;
  text: string;
};

const FIRST_LETTER = 65;

function toChoiceLetter(index: number): string {
  return String.fromCodePoint(FIRST_LETTER + index);
}

function Choices({ choices, speakMath }: { choices: string[]; speakMath: SpeakMath }) {
  return (
    <ol data-slot="choices">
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

export function Questions({
  questions,
  speakMath,
}: {
  questions: Question[];
  speakMath: SpeakMath;
}) {
  return (
    <ol data-slot="questions">
      {questions.map(({ choices, drawing, drawingRoom, figure, lines = 0, text }, index) => (
        <li key={text}>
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
            {choices && <Choices choices={choices} speakMath={speakMath} />}
            {drawingRoom && <div data-slot="drawing-room" style={{ height: `${drawingRoom}mm` }} />}
            {Array.from({ length: lines }, (_, line) => (
              <div aria-hidden="true" data-slot="writing-line" key={line} />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
