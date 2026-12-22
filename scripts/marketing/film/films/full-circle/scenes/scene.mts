/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { type Layer, type Moment } from "../../../stage.mts";
import { WORDS, type Word } from "../words.mts";

export const BPM = 120;

export const seconds = (beat: number) => (beat * 60) / BPM;

/**
 * White words lying on the picture: bottom left on the wide cut, where the circle leaves a corner
 * free, and above the circle on the vertical one.
 */
export function say(now: Moment, word: Word, { at = 0 }: { at?: number } = {}): Layer[] {
  if (now.beat < at - 1e-6) {
    return [];
  }

  const text: string = WORDS[now.lang][word];
  const lines = text.replaceAll("/", now.pick("\n", " ")).split("\n");
  const size = 132;

  return [
    {
      // Beside a round object there's less room than beside a phone.
      fit: now.pick(text.includes("/") ? 400 : 740, 840),
      html: `<div style="display:inline-block;font-size:${size}px;font-weight:800;letter-spacing:-.05em;line-height:.98;color:#fff;white-space:nowrap;text-shadow:0 2px 5px rgb(0 0 0/.4),0 6px 44px rgb(0 0 0/.6)">${lines.map((line) => `<div>${line}</div>`).join("")}</div>`,
      id: `say-${word}`,
      width: 1600,
      x: now.pick(96, 120),
      y: now.pick(990, 650) - lines.length * size,
    },
  ];
}
