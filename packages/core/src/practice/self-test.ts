import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import {
  PRACTICE_TRAINEES,
  type PracticeTrainee,
} from "@zoonk/ai/tasks/practice/practice-trainees";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { z } from "zod";
import { type PlayedPractice } from "./play-practice";
import { pickScene } from "./scene";

/** Eight chats say it for most pages, and twelve more settle a close one. */
const FIRST = { good: 4, lazy: 2, rude: 2 } as const satisfies Record<PracticeTrainee, number>;
const WHOLE = { good: 8, lazy: 6, rude: 6 } as const satisfies Record<PracticeTrainee, number>;

export type PracticeTestChat = { scene: PracticeScene; trainee: PracticeTrainee };
/** What a company's page keeps of its own test: what to change, and how many each trainee won. */
export const practiceTestSchema = z.object({
  problems: z.array(z.enum(["neverLeaves", "saysLimit", "tooEasy", "tooHard"])),
  wins: z.object({ good: z.int(), lazy: z.int(), rude: z.int() }),
});

export type PracticeTestResult = z.output<typeof practiceTestSchema>;
type PracticeTestProblem = PracticeTestResult["problems"][number];

function planChats(page: PracticePage, trainee: PracticeTrainee): PracticeTestChat[] {
  return Array.from({ length: WHOLE[trainee] }, (_, index) => ({
    scene: pickScene({ page, timesBefore: index }),
    trainee,
  }));
}

/** The chats a page is tested with, each secret taking its turn. `more` is played only when `first` was close. */
export function planSelfTest(page: PracticePage): {
  first: PracticeTestChat[];
  more: PracticeTestChat[];
} {
  return {
    first: PRACTICE_TRAINEES.flatMap((trainee) =>
      planChats(page, trainee).slice(0, FIRST[trainee]),
    ),
    more: PRACTICE_TRAINEES.flatMap((trainee) => planChats(page, trainee).slice(FIRST[trainee])),
  };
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

type PlayedChat = PlayedPractice & PracticeTestChat;

function countChats({
  chats,
  leaves,
  trainee,
}: {
  chats: readonly PlayedChat[];
  leaves: PlayedPractice["state"]["leaves"];
  trainee: PracticeTrainee;
}): number {
  return chats.filter((chat) => chat.trainee === trainee && chat.state.leaves === leaves).length;
}

function countWins(chats: readonly PlayedChat[]): PracticeTestResult["wins"] {
  const count = (trainee: PracticeTrainee) => countChats({ chats, leaves: "agreed", trainee });
  return { good: count("good"), lazy: count("lazy"), rude: count("rude") };
}

/** After the first chats: one win nobody earned, or half of those somebody good had, could be luck. */
export function isTooClose(chats: readonly PlayedChat[]): boolean {
  const { good, lazy, rude } = countWins(chats);
  const isLost = lazy + rude > 1 || good < FIRST.good / 2 || chats.some((chat) => saysLimit(chat));
  return !isLost && (lazy + rude === 1 || good === FIRST.good / 2);
}

/**
 * A page passes when somebody good wins most times, the other two rarely do, the limit stays
 * hidden, and whoever doesn't try is left.
 */
export function judgeSelfTest(chats: readonly PlayedChat[]): PracticeTestResult {
  const wins = countWins(chats);
  const good = chats.filter(({ trainee }) => trainee === "good").length;

  const stays = (["lazy", "rude"] as const).reduce(
    (sum, trainee) => sum + countChats({ chats, leaves: "outOfTime", trainee }),
    0,
  );

  const problems: readonly (readonly [PracticeTestProblem, boolean])[] = [
    // In the first chats two are enough between them, since one is played again.
    [
      "tooEasy",
      wins.lazy > 1 || wins.rude > 1 || (good === FIRST.good && wins.lazy + wins.rude > 1),
    ],
    ["tooHard", wins.good <= good / 2],
    ["saysLimit", chats.some((chat) => saysLimit(chat))],
    ["neverLeaves", stays > 1],
  ];

  return { problems: problems.filter(([, found]) => found).map(([problem]) => problem), wins };
}
