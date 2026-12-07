import { type TestCase } from "@/lib/types";
import {
  type ConnectionSkill,
  type GoalConnectionsInput,
} from "@zoonk/ai/tasks/curriculum/goal-connections";

const NEEDED_BY = "needed by ";

/** Skills written as the model reads them: `key | name | description`, then `outcome` and `needed by …`. */
export function skillLines(lines: string): ConnectionSkill[] {
  return lines
    .trim()
    .split("\n")
    .map((line) => {
      const [key, name, description, ...marks] = line.split(" | ").map((part) => part.trim());

      if (!key || !name || !description) {
        throw new Error(`A skill line needs a key, a name and a description: ${line}`);
      }

      const neededBy = marks.find((mark) => mark.startsWith(NEEDED_BY));

      return {
        description,
        key,
        name,
        neededBy: neededBy ? neededBy.slice(NEEDED_BY.length).split(", ") : [],
        outcome: marks.includes("outcome"),
      };
    });
}

/** First- and second-person words a learner types about themselves; a goal's general form has none. */
const LEARNER_WORDS: Record<string, RegExp> = {
  de: /\b(?:ich|mein|meine|meinen|meinem|meiner|mich|mir|du|dein|deine)\b/iu,
  en: /\b(?:i|i'm|i've|my|me|mine|you|your)\b/iu,
  es: /(?<!\p{L})(?:yo|mi|mis|me|tú|tu|tus)(?!\p{L})/iu,
  pt: /(?<!\p{L})(?:eu|meu|minha|meus|minhas|me|você|vocês)(?!\p{L})/iu,
};

/**
 * The task sends its input to providers that may train on prompts (`libraryInput`), so a case holds
 * only a goal's general form and Library skills. Loading the cases throws on one that reads as a
 * learner's own words, before any model sees it.
 */
export function libraryOnly(
  testCase: TestCase<never, GoalConnectionsInput>,
): TestCase<never, GoalConnectionsInput> {
  const { goal, language, skills } = testCase.userInput;
  const learnerWords = LEARNER_WORDS[language];

  if (!learnerWords) {
    throw new Error(`${testCase.id}: no learner-words sentinel for "${language}"`);
  }

  const texts = [goal, ...skills.flatMap((skill) => [skill.name, skill.description])];
  const learnerText = texts.find((text) => learnerWords.test(text));

  if (learnerText) {
    throw new Error(
      `${testCase.id}: a case holds a goal's general form and Library skills only, and this reads as a learner's own words: ${learnerText}`,
    );
  }

  return testCase;
}
