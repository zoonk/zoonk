/**
 * The Zoonk 2.0 launch film, in the cutouts style: a joke per subject, each one a real piece of the
 * app cut out of paper.
 */
import { type Film } from "../../stage.mts";
import { call } from "./scenes/call.mts";
import { any, cover, go } from "./scenes/ending.mts";
import { exam } from "./scenes/exam.mts";
import { ada, light, note } from "./scenes/lessons.mts";
import { goals, opening } from "./scenes/opening.mts";
import { plan, press } from "./scenes/plan.mts";

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = {
  bpm: 120,
  fps: 24,
  shots: [opening, ...goals, press, plan, call, light, note, ada, exam, any, go],
  stills: [cover],
};
