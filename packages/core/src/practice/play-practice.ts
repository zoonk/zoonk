import { type MarkedPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { type PracticeTurn } from "@zoonk/ai/tasks/practice/practice-turn";
import { type HeardLine, type PracticeState, moveMood, startMood } from "./mood";

/** Each is one model call, so a workflow can make each one a step of its own. */
export type PracticeParts = {
  answer: (input: { said: readonly PracticeSaid[]; turn: PracticeTurn }) => Promise<string>;
  mark: (input: { before: readonly PracticeSaid[]; line: string }) => Promise<MarkedPracticeLine>;
  /** What whoever practices says next. Empty when they say nothing. */
  speak: (input: { said: readonly PracticeSaid[] }) => Promise<string>;
};

export type PlayedPractice = { said: PracticeSaid[]; state: PracticeState };

async function hear({
  line,
  mark,
  said,
}: Pick<PracticeParts, "mark"> & {
  line: string;
  said: readonly PracticeSaid[];
}): Promise<HeardLine> {
  if (line === "") {
    return "silence";
  }

  const { marks } = await mark({ before: said, line });
  return { ...NO_MARKS, ...marks };
}

async function playOn({
  parts,
  played,
}: {
  parts: PracticeParts;
  played: PlayedPractice;
}): Promise<PlayedPractice> {
  if (played.state.leaves) {
    return played;
  }

  const line = await parts.speak({ said: played.said });
  const heard = await hear({ line, mark: parts.mark, said: played.said });
  const state = moveMood({ line: heard, state: played.state });
  const said: PracticeSaid[] = [...played.said, { side: "person", words: line }];
  const words = await parts.answer({ said, turn: state.turn });

  return playOn({ parts, played: { said: [...said, { side: "other", words }], state } });
}

/** Plays a whole practice by the rules a person gets. It always ends: patience runs out. */
export async function playPractice({
  isHard,
  parts,
  scene,
}: {
  isHard: boolean;
  parts: PracticeParts;
  scene: PracticeScene;
}): Promise<PlayedPractice> {
  return playOn({
    parts,
    played: {
      said: [{ side: "other", words: scene.opening }],
      state: startMood({ isHard, starts: scene.starts }),
    },
  });
}
