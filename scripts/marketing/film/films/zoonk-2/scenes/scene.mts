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
