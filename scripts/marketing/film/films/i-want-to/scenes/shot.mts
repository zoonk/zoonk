/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { words } from "../../../i-want-to/poster.mts";
import { type Color, fit, set } from "../../../i-want-to/type.mts";
import { type Moment, type Shot } from "../../../stage.mts";
import { WORDS } from "../words.mts";

export const say = (now: Moment) => WORDS[now.lang];

export const shot = (name: string, beats: number, draw: Shot["draw"]): Shot => ({
  beats,
  draw,
  name,
});

/** Where the sentence every goal finishes stays: its left end, its baseline and its size. */
export const corner = ({ lang, pick }: Moment) =>
  pick(
    { size: lang === "en" ? 150 : 180, x: 100, y: lang === "en" ? 190 : 205 },
    { size: lang === "en" ? 150 : 190, x: 90, y: lang === "en" ? 390 : 400 },
  );

/** "I want to", in its corner. */
export const want = (now: Moment, color: Color = "ink") =>
  words(say(now).want, { color, ...corner(now) });

/** Letters that hang under the line, so the next one starts lower. */
const HANGS = /[gjpqyçQ]/u;

/**
 * A goal's lines, down from `top`: on one line on the wide cut, and on the vertical one each as wide
 * as the frame takes it. A short word comes out huge that way, and no letter is ever squeezed.
 */
export function block(
  now: Moment,
  text: string,
  { most, top, width }: { most: number; top: number; width: number },
) {
  const rows = now.pick([text.replaceAll("\n", " ")], text.split("\n"));
  let head = top;

  return rows.map((row) => {
    const size = fit([row], width, most);
    const y = head + size * 0.74;
    head = y + size * (HANGS.test(row) ? 0.24 : 0.1);
    return { size, text: row, y };
  });
}

/** The first words, as large as the frame takes them: on two lines when it's narrow. */
export function opening(now: Moment) {
  const text = say(now).want;
  const rows = now.lang === "en" ? now.pick([text], ["I want", "to"]) : [text];
  const size = fit(rows, now.pick(1500, 900), now.pick(620, 400));
  const y = now.pick(now.height / 2 + size * 0.27, now.lang === "en" ? 745 : 860);
  return { rows, size, x: now.pick(100, 64), y };
}

/** The hole's place in the frame, which the bubbles fall into. */
export const holeAt = (now: Moment) => now.pick({ x: 1060, y: 590 }, { x: 560, y: 900 });

/** The film's cursor: a bar beside the letters, a little taller than them. */
export const cursor = (text: string, size: number, x: number, y: number) => ({
  height: size * 0.98,
  width: size * 0.085,
  x: x + set(text, size).width + size * 0.09,
  y: y - size * 0.82,
});
