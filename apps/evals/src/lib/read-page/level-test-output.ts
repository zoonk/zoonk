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

type Speaking = { level: string; sentence: string; translation: string };

type LevelTestOutput = {
  confirmations?: Question[];
  questions?: Question[];
  speaking?: Speaking[];
};

function speakingCard(item: Speaking): Html {
  return html`<div class="item">
    <p class="tag">Speaking: the learner reads this aloud</p>
    <p class="title">${item.sentence}</p>
    <p class="meta">${item.translation}</p>
  </div>`;
}

function count(total: number, one: string): string {
  return `${total} ${one}${total === 1 ? "" : "s"}`;
}

/** Questions and speaking sentences grouped by CEFR level, so A's B2 sits beside B's B2. */
function sections({ output }: { output: string }): Section[] {
  const parsed = JSON.parse(output) as LevelTestOutput;
  const questions = parsed.questions ?? parsed.confirmations ?? [];
  const speaking = parsed.speaking ?? [];

  const levels = [...new Set([...questions, ...speaking].map((item) => item.level))].toSorted(
    (left, right) => levelOrder(left) - levelOrder(right),
  );

  return levels.map((level) => {
    const asked = questions.filter((question) => question.level === level);
    const said = speaking.filter((item) => item.level === level);

    return {
      body: html`${asked.map((question) => questionCard(question))}${said.map((item) => speakingCard(item))}`,
      key: level,
      label: [
        level,
        count(asked.length, "question"),
        said.length > 0 && count(said.length, "sentence"),
      ]
        .filter(Boolean)
        .join(" · "),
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
