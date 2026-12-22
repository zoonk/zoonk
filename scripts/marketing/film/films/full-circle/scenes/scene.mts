/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { type Layer, type Moment } from "../../../stage.mts";
import { WORDS, type Word } from "../words.mts";

export const BPM = 120;

export const seconds = (beat: number) => (beat * 60) / BPM;

type Place = { at?: number; foot?: number };

/** The shade a cloth takes in its own red, and the one everything else takes. */
const SHADES = { cloth: "60 0 10", plain: "14 10 14" };

const SIZE = 132;

const linesOf = (now: Moment, word: Word) => {
  const text: string = WORDS[now.lang][word];
  return text.replaceAll("/", now.pick("\n", " ")).split("\n");
};

/** Where a line's words go: bottom left on the wide cut, and above the circle on the vertical one. */
const spot = (now: Moment, count: number, foot: number) => ({
  x: now.pick(96, 120),
  y: now.pick(990, foot) - count * SIZE,
});

const waits = (now: Moment, at: number) => now.beat < at - 1e-6;

/** A little shade on a busy table, so the words over it stay easy to read. Goes under the phone. */
export function shade(
  now: Moment,
  word: Word,
  { at = 0, foot = 650, on = "plain" }: Place & { on?: keyof typeof SHADES } = {},
): Layer[] {
  const count = linesOf(now, word).length;
  const { x, y } = spot(now, count, foot);

  return waits(now, at)
    ? []
    : [
        {
          height: count * SIZE + 420,
          html: `<div style="width:100%;height:100%;background:radial-gradient(closest-side,rgb(${SHADES[on]}/.52),rgb(${SHADES[on]}/.44) 45%,rgb(${SHADES[on]}/.16) 75%,transparent)"></div>`,
          id: `shade-${word}`,
          width: 1240,
          x: x - 330,
          y: y - 210,
        },
      ];
}

/** White words lying on the picture. */
export function say(now: Moment, word: Word, { at = 0, foot = 650 }: Place = {}): Layer[] {
  if (waits(now, at)) {
    return [];
  }

  const lines = linesOf(now, word);
  const beside: string = WORDS[now.lang][word];

  return [
    {
      // Beside a round object there's less room than beside a phone.
      fit: now.pick(beside.includes("/") ? 400 : 680, 840),
      html: `<div style="display:inline-block;font-size:${SIZE}px;font-weight:800;letter-spacing:-.05em;line-height:.98;color:#fff;white-space:nowrap;text-shadow:0 2px 4px rgb(20 6 8/.5),0 0 22px rgb(20 6 8/.5),0 0 70px rgb(20 6 8/.6)">${lines.map((line) => `<div>${line}</div>`).join("")}</div>`,
      id: `say-${word}`,
      width: 1600,
      ...spot(now, lines.length, foot),
    },
  ];
}
