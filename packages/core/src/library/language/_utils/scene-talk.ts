import { readStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameText } from "./grammar-tip";
import { type FootingParams, listReplies } from "./lesson-footing";
import { splitPhrases } from "./shown-forms";

function isSaidIn({ line, turn }: { line: string; turn: string }): boolean {
  const said = splitPhrases(turn);
  return splitPhrases(line).every((phrase) => said.includes(phrase));
}

export function listBrokenSceneProblems({ content, inputs }: FootingParams): string[] {
  if (!readStageRules(inputs).scene) {
    return [];
  }

  const [starts, answers, breaks] = content.sentences.map(({ sentence }) => sentence);
  const opens = content.conversation?.turns[0]?.them.text;
  const resumes = content.secondConversation?.turns[0]?.them.text;
  const said = [answers, ...listReplies(content)].filter((line) => line !== undefined);

  const repeated = said.filter(
    (line, index) => said.findIndex((other) => isSameText(line, other)) < index,
  );

  return [
    breaks
      ? []
      : "The scene has no line that goes wrong. Fix: write three different `sentences`: how the other person starts, what the learner says to it, and the line they don't catch, which `secondConversation` starts on.",
    starts && opens && isSameText(starts, opens)
      ? `The scene starts on “${starts}”, which the learner answers with “${answers}”, and \`conversation\` starts on it again. Fix: begin \`conversation\` with what the other person says next.`
      : [],
    breaks && resumes && !isSaidIn({ line: breaks, turn: resumes })
      ? `What the learner doesn't catch is “${breaks}”, and \`secondConversation\` starts on “${resumes}” instead. Fix: start it on the same line.`
      : [],
    repeated.map(
      (line) =>
        `The learner says “${line}” twice in one talk. Fix: give one of the two turns something else to answer.`,
    ),
  ].flat();
}
