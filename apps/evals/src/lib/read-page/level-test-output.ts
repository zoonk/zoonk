import { languageName } from "@/lib/comparisons/labels";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { type Html, html } from "./html";
import { type CaseHeader, type OutputRenderer, type Section } from "./output-renderer";
import { richText } from "./rich-text";

type Question = {
  answerIndex?: number;
  answerIndices?: number[];
  level: string;
  options: string[];
  passage: string;
  question: string;
  skill: string;
};

type LevelTestInput = { learnerLanguage: string; level?: string; targetLanguage: string };

function isKey(question: Question, index: number): boolean {
  return question.answerIndices?.includes(index) ?? question.answerIndex === index;
}

function questionCard(question: Question): Html {
  const listening = question.skill === "listening";
  const many = question.answerIndices !== undefined;

  return html`<div class="item">
    <p class="tag">
      ${listening ? "Listening: the learner hears this, never reads it" : "Reading"}
    </p>
    <blockquote>${richText(question.passage)}</blockquote>
    <p class="question">${question.question}</p>
    ${many && html`<p class="meta">Select all that apply</p>`}
    <ul class="options">
      ${question.options.map(
        (option, index) =>
          html`<li class="${isKey(question, index) ? "right" : "wrong"}">
            <span class="mark">${isKey(question, index) ? "✓" : "✗"}</span>
            <div>${option}</div>
          </li>`,
      )}
    </ul>
  </div>`;
}

function levelOrder(level: string): number {
  return (CEFR_LEVELS as readonly string[]).indexOf(level);
}

function readQuestions(output: string): Question[] {
  const parsed = JSON.parse(output) as { confirmations?: Question[]; questions?: Question[] };
  return parsed.questions ?? parsed.confirmations ?? [];
}

/** Questions grouped by CEFR level, so A's B2 sits beside B's B2 even when counts differ. */
function sections({ output }: { output: string }): Section[] {
  const questions = readQuestions(output);

  const levels = [...new Set(questions.map((question) => question.level))].toSorted(
    (left, right) => levelOrder(left) - levelOrder(right),
  );

  return levels.map((level) => {
    const group = questions.filter((question) => question.level === level);

    return {
      body: html`${group.map((question) => questionCard(question))}`,
      key: level,
      label: `${level} · ${group.length} ${group.length === 1 ? "question" : "questions"}`,
    };
  });
}

function header(input: Record<string, unknown>): CaseHeader {
  const { learnerLanguage, level, targetLanguage } = input as LevelTestInput;

  return {
    facts: [
      `Learning ${languageName(targetLanguage)}`,
      `Questions in ${languageName(learnerLanguage)}`,
      level ? `Level ${level}` : "",
    ].filter(Boolean),
    title: level ? "Level confirmation questions" : "Level test bank",
  };
}

export const levelTestRenderer: OutputRenderer = { header, sections };
