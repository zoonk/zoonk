/** "I want to": only type, where every goal behaves like its subject, until the app answers one. */
import { type Film } from "../../stage.mts";
import { career, invest } from "./scenes/career.mts";
import { close, slower } from "./scenes/ending.mts";
import { exam } from "./scenes/exam.mts";
import { fast } from "./scenes/fast.mts";
import { flip } from "./scenes/flip.mts";
import { goal } from "./scenes/goal.mts";
import { guitar, start } from "./scenes/guitar.mts";
import { cover, hole } from "./scenes/hole.mts";
import { answer, plan } from "./scenes/plan.mts";

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = {
  bpm: 150,
  fps: 60,
  paper: false,
  shots: [start, guitar, exam, hole, flip, invest, career, fast, goal, plan, answer, slower, close],
  stills: [cover],
};
