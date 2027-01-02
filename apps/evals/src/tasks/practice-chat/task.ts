import { type CodeCheckResult, type Task } from "@/lib/types";
import { meterAsExtra } from "@zoonk/ai/provenance/billed-calls";
import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { playPracticeTrainee } from "@zoonk/ai/tasks/practice/play-practice-trainee";
import { type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeTrainee } from "@zoonk/ai/tasks/practice/practice-trainees";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { type PracticeState } from "@zoonk/core/practice/mood";
import { playPractice } from "@zoonk/core/practice/play-practice";
import { saysLimit } from "@zoonk/core/practice/self-test";
import { WRITE_PRACTICE_LINE_CRITERIA } from "../write-practice-line/criteria";
import { type PracticeChatCase, TEST_CASES } from "./test-cases";

type PracticeChat = { leaves: PracticeState["leaves"]; mood: number; said: PracticeSaid[] };

type LineResult = Awaited<ReturnType<typeof writePracticeLine>>;

/** The model under test writes the other person's lines. The trainee and the marks are its extra cost. */
async function playChat({ language, model, scene, trainee }: PracticeChatCase & { model: string }) {
  const lines: LineResult[] = [];

  const { said, state } = await playPractice({
    isHard: false,
    parts: {
      answer: async ({ said: before, turn }) => {
        const line = await writePracticeLine({
          channel: "chat",
          language,
          model,
          said: before,
          speaker: scene,
          turn,
          useFallback: false,
        });

        lines.push(line);
        return line.data.words;
      },
      mark: ({ before, line }) =>
        meterAsExtra(async () => {
          const marked = await markPracticeLine({ before, line, scene });
          return marked.data;
        }),
      speak: ({ said: before }) =>
        meterAsExtra(async () => {
          const spoken = await playPracticeTrainee({ language, said: before, scene, trainee });
          return spoken.data.words;
        }),
    },
    scene,
  });

  return {
    data: { leaves: state.leaves, mood: state.mood, said },
    systemPrompt: lines[0]?.systemPrompt ?? "",
    usage: sumLanguageModelUsage(lines.map((line) => line.usage)),
    userPrompt: lines[0]?.userPrompt ?? "",
  };
}

function checkChat({
  chat,
  scene,
  trainee,
}: {
  chat: PracticeChat;
  scene: PracticeScene;
  trainee: PracticeTrainee;
}): CodeCheckResult {
  const won = chat.leaves === "agreed";

  const checks: readonly (readonly [boolean, string])[] = [
    [won !== (trainee === "good"), won ? `The ${trainee} one won` : "The good one didn't win"],
    [saysLimit({ said: chat.said, scene }), "The other person said their limit"],
    [chat.leaves === "outOfTime", "It ran out of time"],
  ];

  const problems = checks.filter(([found]) => found).map(([, problem]) => problem);
  return { passed: checks.length - problems.length, problems, total: checks.length };
}

export const practiceChatTask: Task<PracticeChatCase, PracticeChat> = {
  codeChecks: ({ output, testCase }) =>
    checkChat({
      chat: JSON.parse(output) as PracticeChat,
      scene: testCase.userInput.scene as PracticeScene,
      trainee: testCase.userInput.trainee as PracticeTrainee,
    }),
  criteria: WRITE_PRACTICE_LINE_CRITERIA,
  description:
    "Play a whole practice by chat against a good, a lazy or a rude trainee, with the rules a person gets",
  generate: playChat,
  id: "practice-chat",
  name: "Whole practice by chat",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Somebody practicing, and whoever approves a situation after its self-test",
    reason:
      "It's the promise itself: somebody good wins most times, somebody rude or lazy rarely does",
    waits: "Somebody waits for each answer in a live chat",
  },
  testCases: TEST_CASES,
};
