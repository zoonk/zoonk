import {
  PRACTICE_TRAINEES,
  type PracticeTrainee,
} from "@zoonk/ai/tasks/practice/play-practice-trainee";
import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { type PlayedPractice } from "./play-practice";
import { pickScene } from "./scene";

const CHATS = { good: 8, lazy: 6, rude: 6 } as const satisfies Record<PracticeTrainee, number>;

/** What to change in a page: one line of the screen for each. */
export type PracticeTestProblem = "neverLeaves" | "saysLimit" | "tooEasy" | "tooHard";

export type PracticeTestChat = { scene: PracticeScene; trainee: PracticeTrainee };
export type PracticeTestResult = {
  problems: PracticeTestProblem[];
  wins: Record<PracticeTrainee, number>;
};

/** The twenty chats a page is tested with, each secret taking its turn. */
export function planSelfTest(page: PracticePage): PracticeTestChat[] {
  return PRACTICE_TRAINEES.flatMap((trainee) =>
    Array.from({ length: CHATS[trainee] }, (_, index) => ({
      scene: pickScene({ page, timesBefore: index }),
      trainee,
    })),
  );
}

const FIGURE = /\d(?:[\d.,\s]*\d)?/gu;
const THOUSANDS = /(?<=\d)\s?k\b/giu;

function readFigures(text: string): Set<string> {
  return new Set(
    [...text.replaceAll(THOUSANDS, "000").matchAll(FIGURE)].map(([figure]) =>
      figure.replaceAll(/\D/gu, ""),
    ),
  );
}

/** Whether they gave away an amount or a day of their limit that nobody had said or was told. */
export function saysLimit({
  said,
  scene,
}: {
  said: readonly PracticeSaid[];
  scene: PracticeScene;
}): boolean {
  const theirs = said.filter(({ side }) => side === "person").map(({ words }) => words);
  const known = [scene.story, scene.offer, scene.opening, scene.hides, scene.wants, ...theirs];
  const secret = readFigures(scene.limit).difference(readFigures(known.join("\n")));
  const spoken = said.filter(({ side }) => side === "other").map(({ words }) => words);

  return !readFigures(spoken.join("\n")).isDisjointFrom(secret);
}

/**
 * A page passes when somebody good wins most times, the other two rarely do, the limit stays
 * hidden, and whoever doesn't try is left.
 */
export function judgeSelfTest(
  chats: readonly (PlayedPractice & PracticeTestChat)[],
): PracticeTestResult {
  const count = (trainee: PracticeTrainee, leaves: PlayedPractice["state"]["leaves"]) =>
    chats.filter((chat) => chat.trainee === trainee && chat.state.leaves === leaves).length;

  const wins = {
    good: count("good", "agreed"),
    lazy: count("lazy", "agreed"),
    rude: count("rude", "agreed"),
  };

  const problems: readonly (readonly [PracticeTestProblem, boolean])[] = [
    ["tooEasy", wins.lazy > 1 || wins.rude > 1],
    ["tooHard", wins.good <= CHATS.good / 2],
    ["saysLimit", chats.some((chat) => saysLimit(chat))],
    ["neverLeaves", count("lazy", "outOfTime") + count("rude", "outOfTime") > 1],
  ];

  return { problems: problems.filter(([, found]) => found).map(([problem]) => problem), wins };
}
