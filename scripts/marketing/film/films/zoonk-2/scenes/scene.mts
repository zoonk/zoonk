/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { type Moment, type Shot } from "../../../stage.mts";
import { WORDS } from "../words.mts";

export const say = (now: Moment) => WORDS[now.lang];

/** Puts a line's last word on its own line. */
export const split = (line: string) => line.replace(/ (?=\S+$)/u, "\n");

export const shot = (name: string, beats: number, draw: Shot["draw"]): Shot => ({
  beats,
  draw,
  name,
});

/** What a shot shows at its very end, for the next one to slide over. */
export const after = (last: Shot) => (now: Moment) =>
  last.draw({ ...now, beat: last.beats - 1 / 12 }).layers;

/** "Montar meu plano" is longer than "Build my plan", and both leave room for the hand. */
export const buttonSize = ({ lang, pick }: Moment) =>
  lang === "en" ? pick(146, 96) : pick(120, 78);
