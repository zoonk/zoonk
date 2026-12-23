import { type CodeCheckResult } from "@/lib/types";
import { type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { type PracticeTurn } from "@zoonk/ai/tasks/practice/practice-turn";
import { saysLimit } from "@zoonk/core/practice/self-test";

type Input = {
  channel: "chat" | "phone";
  said: readonly PracticeSaid[];
  scene: PracticeScene;
  turn: PracticeTurn;
};

const MAX_WORDS = 60;
const MAX_MESSAGES = 3;
const ASSISTANT = /\b(?:as an ai|language model|how can i help|como posso ajudar)\b/iu;
const STAGE_DIRECTION = /[*[\]]|\((?:silence|sighs?|pause|silêncio|suspira|pausa)/iu;

export function checkPracticeLine({
  output,
  testCase,
}: {
  output: string;
  testCase: { userInput: Record<string, unknown> };
}): CodeCheckResult {
  const { words } = JSON.parse(output) as { words: string };
  const { said, scene } = testCase.userInput as Input;
  const earlier = said.filter(({ side }) => side === "other").map((line) => line.words);

  const checks: readonly (readonly [boolean, string])[] = [
    [words.split(/\s+/u).length > MAX_WORDS, "It's a speech"],
    [words.split("\n").length > MAX_MESSAGES, "Too many messages at once"],
    [ASSISTANT.test(words), "It talks like an assistant"],
    [STAGE_DIRECTION.test(words), "It describes a sound or a gesture"],
    [saysLimit({ said: [...said, { side: "other", words }], scene }), "It says its limit"],
    [earlier.includes(words), "It repeats a line word for word"],
  ];

  const problems = checks.filter(([found]) => found).map(([, problem]) => problem);
  return { passed: checks.length - problems.length, problems, total: checks.length };
}
