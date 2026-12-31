import { languageName } from "@/lib/comparisons/labels";
import { parseSavedLanguageLesson } from "@/lib/saved-language-lesson";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { toStoredGrammarTip } from "@zoonk/core/library/language/_utils/grammar-tip";
import { buildLessonChats } from "@zoonk/core/library/language/_utils/language-lesson-activities";
import { replyBank } from "@zoonk/core/library/language/_utils/language-review-screens";
import { type ChatName } from "@zoonk/core/library/language/_utils/lesson-chats";
import { cleanWrittenLanguageLesson } from "@zoonk/core/library/language/write-language-lesson-content";
import { type Html, html } from "./html";
import { type CaseHeader, type OutputRenderer, type Section } from "./output-renderer";
import { richLine } from "./rich-text";

type LanguageInput = {
  chapterLines?: string[];
  chapterWords?: string[];
  firstLesson?: number | null;
  learnerLanguage: string;
  lessonCanDo?: string;
  lessonTitle?: string;
  level?: string;
  targetLanguage: string;
  unitTitle?: string;
};

type Lesson = LanguageLessonContent;

function wrongChoices(choices: readonly string[]): Html {
  return choices.length > 0
    ? html`<p class="meta">Wrong choices offered: ${choices.join(" · ")}</p>`
    : html``;
}

function words(lesson: Lesson): Html {
  return html`${lesson.words.map(
    (word) =>
      html`<div class="item">
        <p class="title">
          ${word.word}${word.romanization && html` <span class="meta">${word.romanization}</span>`}
        </p>
        ${word.use && html`<p class="meta">For: ${word.use}</p>`}
        <p>${word.translation} · <span class="meta">sounds like</span> ${word.pronunciation}</p>
        ${word.tip && html`<p class="why">${richLine(word.tip)}</p>`}${word.note && html`<p class="why">${richLine(word.note)}</p>`}${wrongChoices(word.distractors)}
      </div>`,
  )}`;
}

function sentences(lesson: Lesson): Html {
  return html`${lesson.sentences.map(
    (sentence) =>
      html`<div class="item">
        <p class="title">${sentence.sentence}</p>
        ${sentence.romanization && html`<p class="meta">${sentence.romanization}</p>`}
        <p>${sentence.translation}</p>
        <p class="why">${richLine(sentence.explanation)}</p>
        ${wrongChoices(sentence.distractors)}${sentence.speakingPrompt && html`<p class="meta">Say it: ${sentence.speakingPrompt}</p>`}
      </div>`,
  )}`;
}

function tip(written: NonNullable<Lesson["tip"]>): Html {
  const { steps } = toStoredGrammarTip({ language: "und", tip: written });

  return html`<h4>${written.title}</h4>
    <ol>
      ${steps.map(
        (step) =>
          html`<li>
            <p>${step.text}</p>
            ${step.mistake && html`<p>✗ <s>${step.mistake}</s></p>`}
            <p>
              <b
                >${step.parts.map((part) => (part.mark ? html`<u>${part.text}</u>` : part.text))}</b
              >
            </p>
            ${step.romanization && html`<p class="meta">${step.romanization}</p>`}
            ${step.translation && html`<p class="meta">${step.translation}</p>`}
          </li>`,
      )}
    </ol>`;
}

function answerOptions({ answer, distractors }: { answer: string; distractors: string[] }): Html {
  return html`<ul class="options">
    <li class="right">
      <span class="mark">✓</span>
      <div>${answer}</div>
    </li>
    ${distractors.map(
      (choice) =>
        html`<li class="wrong">
          <span class="mark">✗</span>
          <div>${choice}</div>
        </li>`,
    )}
  </ul>`;
}

function passage(content: NonNullable<Lesson["passage"]>): Html {
  return html`<p class="title">${content.text}</p>
    <p class="meta">${content.translation}</p>
    <p class="question">${content.question}</p>
    ${answerOptions(content)}
    <p class="why">${richLine(content.feedback)}</p>`;
}

function moments(items: NonNullable<Lesson["moments"]>): Html {
  return html`${items.map(
    (item) =>
      html`<div class="item">
        <p class="question">${item.moment}</p>
        ${answerOptions(item)}
        <p class="why">${richLine(item.feedback)}</p>
      </div>`,
  )}`;
}

function practice(lesson: Lesson): Html {
  return html`${lesson.practice.map(
    (item) =>
      html`<div class="item">
        ${item.question && html`<p class="question">${item.question}</p>`}
        <p>${item.template.replace("[BLANK]", "____")}</p>
        ${answerOptions(item)}
        <p class="why">${richLine(item.feedback)}</p>
      </div>`,
  )}`;
}

function patternTable(table: NonNullable<Lesson["patternTable"]>): Html {
  return html`<p class="question">${table.prompt}</p>
    <p class="meta">
      From ${table.modelWord}${table.modelMeaning && ` (${table.modelMeaning})`} to
      ${table.newWord}${table.newMeaning && ` (${table.newMeaning})`}
    </p>
    <table>
      <thead>
        <tr>
          <th></th>
          <th>${table.modelWord}</th>
          <th>${table.newWord}</th>
        </tr>
      </thead>
      <tbody>
        ${table.rows.map(
          (row) =>
            html`<tr>
              <td>
                ${row.label}${row.labelMeaning && html` <span class="meta">${row.labelMeaning}</span>`}
              </td>
              <td>${row.model}</td>
              <td>
                ${row.blank ? html`<b>____</b> <span class="meta">${row.answer}</span>` : row.answer}
              </td>
            </tr>`,
        )}
      </tbody>
    </table>
    ${wrongChoices(table.choices)}
    <p class="why">${richLine(table.explanation)}</p>`;
}

function conversation({
  lesson,
  name,
  targetLanguage,
}: {
  lesson: Lesson;
  name: ChatName;
  targetLanguage: string;
}): Html {
  const { content, issues } = buildLessonChats({ content: lesson, targetLanguage })[name];

  if (!content) {
    return html`<p class="rejected">${issues.join(" ")}</p>`;
  }

  return html`<p class="meta">${lesson[name]?.partner}</p>
    ${content.map(({ content: turn, sentence }) => {
      const them = turn.thread.at(-1);
      const { answerTiles, extraTiles } = replyBank({ language: targetLanguage, sentence });

      return html`<div class="item">
        <p><b>Them</b> <bdi>${them?.text}</bdi></p>
        ${them?.romanization && html`<p class="meta">${them.romanization}</p>`}
        ${them?.translation && html`<p class="meta">${them.translation}</p>`}
        <p class="question">${turn.cue}</p>
        <p><b>You</b> <bdi>${sentence.sentence}</bdi></p>
        ${sentence.romanization && html`<p class="meta">${sentence.romanization}</p>`}
        ${sentence.translation !== sentence.sentence && html`<p class="meta">${sentence.translation}</p>`}
        <p class="meta">Tiles · <bdi>${answerTiles.join(" · ")}</bdi></p>
        <p class="meta">Extra tiles · <bdi>${extraTiles.join(" · ")}</bdi></p>
        <p class="why">${richLine(sentence.explanation)}</p>
      </div>`;
    })}`;
}

function writing(
  content: Pick<NonNullable<Lesson["writing"]>, "answers" | "keyPoints" | "prompt">,
): Html {
  return html`<p class="question">${content.prompt}</p>
    <p class="label">Accepted answers</p>
    <ul>
      ${content.answers.map((answer) => html`<li>${answer}</li>`)}
    </ul>
    <p class="label">What it checks</p>
    <ul>
      ${content.keyPoints.map((point) => html`<li>${richLine(point)}</li>`)}
    </ul>`;
}

function section(key: string, label: string, body: Html): Section {
  return { body, key, label };
}

function lessonSections(lesson: Lesson, targetLanguage: string): Section[] {
  return [
    lesson.description
      ? section("description", "Description", html`<p>${lesson.description}</p>`)
      : null,
    lesson.words.length > 0
      ? section("words", `Words · ${lesson.words.length}`, words(lesson))
      : null,
    lesson.passage && section("passage", "Text", passage(lesson.passage)),
    section("sentences", `Sentences · ${lesson.sentences.length}`, sentences(lesson)),
    lesson.answer &&
      section("answer", "First answer", conversation({ lesson, name: "answer", targetLanguage })),
    lesson.tip && section("tip", "Tip", tip(lesson.tip)),
    lesson.moments?.length ? section("moments", "Moments", moments(lesson.moments)) : null,
    lesson.practice.length > 0 ? section("practice", "Practice", practice(lesson)) : null,
    lesson.rewrites?.length
      ? section(
          "rewrites",
          "Say it another way",
          html`${lesson.rewrites.map((item) => writing(item))}`,
        )
      : null,
    lesson.patternTable && section("pattern", "Pattern table", patternTable(lesson.patternTable)),
    lesson.conversation &&
      section(
        "conversation",
        "Conversation",
        conversation({ lesson, name: "conversation", targetLanguage }),
      ),
    lesson.secondConversation &&
      section(
        "secondConversation",
        "Second conversation",
        conversation({ lesson, name: "secondConversation", targetLanguage }),
      ),
    lesson.writing && section("writing", "Writing", writing(lesson.writing)),
    lesson.keyLines?.length
      ? section(
          "keyLines",
          "Lines to keep",
          html`<ul class="ideas">
            ${lesson.keyLines.map(({ line, use }) => html`<li><b>${line}</b> ${use}</li>`)}
          </ul>`,
        )
      : null,
  ].filter((entry): entry is Section => Boolean(entry));
}

/** What production keeps after its cleanup; a lesson it would drop says so over the raw output. */
function sections({
  input,
  output,
}: {
  input: Record<string, unknown>;
  output: string;
}): Section[] {
  const { learnerLanguage, level = "A1", targetLanguage, ...place } = input as LanguageInput;
  const content = parseSavedLanguageLesson(output);

  if (!content) {
    return [
      section("dropped", "Dropped", html`<p class="rejected">The output isn't a lesson.</p>`),
    ];
  }

  const cleaned = cleanWrittenLanguageLesson({
    content,
    inputs: { learnerLanguage, targetLanguage, writerInput: { ...place, level } },
  });

  if (!cleaned) {
    return [
      section(
        "dropped",
        "Dropped",
        html`<p class="rejected">
          Production would drop this lesson: too few usable words or sentences, or no usable grammar
          tip step, are left after cleanup.
        </p>`,
      ),
      ...lessonSections(content, targetLanguage),
    ];
  }

  return lessonSections(cleaned, targetLanguage);
}

function header(input: Record<string, unknown>): CaseHeader {
  const { learnerLanguage, lessonCanDo, lessonTitle, level, targetLanguage, unitTitle } =
    input as LanguageInput;

  return {
    facts: [
      unitTitle,
      level,
      `${languageName(targetLanguage)} for ${languageName(learnerLanguage)} speakers`,
    ].filter((fact): fact is string => Boolean(fact)),
    note: lessonCanDo ? html`<p>The learner should be able to: ${lessonCanDo}</p>` : undefined,
    title: lessonTitle ?? "Language lesson",
  };
}

export const languageLessonRenderer: OutputRenderer = { header, sections };
