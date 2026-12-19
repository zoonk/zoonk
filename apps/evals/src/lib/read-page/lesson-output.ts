import { humanizeKey } from "@/lib/comparisons/words";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { evaluateFormula } from "@zoonk/core/library/activities/expression/evaluate-expression";
import { withRecordedNumbers } from "@zoonk/core/library/items/item-math";
import { drawScreen } from "@zoonk/core/library/quality/drawn-screens";
import { repairWrittenLesson } from "@zoonk/core/library/quality/lesson-repairs";
import {
  type StepContentByKind,
  parseStepContent,
} from "@zoonk/core/library/steps/contract/step-contract";
import { type ScreenMathItem, toStepContent } from "@zoonk/core/library/steps/written-screens";
import { type StepKind } from "@zoonk/db";
import { genericValue } from "./generic-output";
import { type Html, html } from "./html";
import { type CaseHeader, type OutputRenderer, type Section } from "./output-renderer";
import { richLine, richText } from "./rich-text";

type Option = { isCorrect: boolean; picture?: { alt: string }; reason?: string; text: string };
type ImageRequest = { alt: string; prompt: string };

type LessonInput = {
  chapterTitle?: string;
  country?: string | null;
  courseTitle?: string;
  data?: ConfirmedDataTable[];
  language: string;
  level?: string;
  spec: LessonSpec | string;
};

const KIND_LABELS: Partial<Record<WrittenScreen["kind"], string>> = {
  check: "Question",
  explanation: "Explanation",
  hookGuess: "Opening guess, not scored",
  hookText: "Opening scene",
  mathCheck: "Calculation question",
  typedAnswer: "Typed answer",
  workedExample: "Worked example",
};

function formatNumber(value: number): string {
  return String(Number(value.toPrecision(10)));
}

function options(list: readonly Option[]): Html {
  return html`<ul class="options">
    ${list.map(
      (option) =>
        html`<li class="${option.isCorrect ? "right" : "wrong"}">
          <span class="mark">${option.isCorrect ? "✓" : "✗"}</span>
          <div>
            ${richLine(option.text)}${option.picture && html`<p class="why">Picture: ${option.picture.alt}</p>`}${option.reason && html`<p class="why">${richLine(option.reason)}</p>`}
          </div>
        </li>`,
    )}
  </ul>`;
}

function picture(image: ImageRequest | undefined): Html {
  return image
    ? html`<details class="pic">
        <summary><span class="tag">Picture</span> ${image.alt}</summary>
        <p class="meta">What the writer asked the image model for: ${image.prompt}</p>
      </details>`
    : html``;
}

function extra(label: string, value: unknown): Html {
  return value
    ? html`<div class="extra">
        <p class="tag">${label}</p>
        ${genericValue(value)}
      </div>`
    : html``;
}

function evaluated(expression: string): string {
  const result = evaluateFormula(expression, {});
  return result.ok ? formatNumber(result.value) : "can't be computed";
}

function guessReveal(content: Extract<ActivityStepContent, { template: "guessReveal" }>): Html {
  const { fields } = content;

  const truth =
    fields.truth.kind === "computed"
      ? evaluated(fields.truth.expression)
      : formatNumber(fields.truth.value);

  return html`<p class="meta">
      The learner drags a slider from ${formatNumber(fields.min)} to ${formatNumber(fields.max)}
      ${fields.unit}, then sees the real value: <b>${truth} ${fields.unit}</b>
    </p>
    ${
      fields.truth.kind === "computed" &&
      html`<ol class="steps">
        ${fields.truth.workings.map(
          (step) =>
            html`<li>
              ${richLine(step.label)}
              <div class="math">${step.expression} = ${evaluated(step.expression)}</div>
            </li>`,
        )}
      </ol>`
    }
    <p class="label">After the reveal</p>
    ${richText(fields.comparison)}${richText(fields.takeaway)}`;
}

function codeRunner(content: Extract<ActivityStepContent, { template: "codeRunner" }>): Html {
  const { fields } = content;

  return html`<p class="label">
      Starter code (the learner can edit line ${fields.editableLines.join(", ")})
    </p>
    <pre><code>${fields.starterCode}</code></pre>
    <p class="label">Solution</p>
    <pre><code>${fields.solution}</code></pre>
    <p class="label">Expected output</p>
    <pre><code>${fields.expectedOutput}</code></pre>
    ${
      fields.mistakes.length > 0 &&
      html`<p class="label">Feedback for likely wrong outputs</p>
        <ul class="mistakes">
          ${fields.mistakes.map(
            (mistake) =>
              html`<li>
                <pre><code>${mistake.output}</code></pre>
                ${richLine(mistake.feedback)}
              </li>`,
          )}
        </ul>`
    }`;
}

function findError(content: Extract<ActivityStepContent, { template: "findError" }>): Html {
  const { fields } = content;

  return html`<p class="label">
      ${fields.author === "ai" ? "An AI assistant's answer" : "The worked answer"}:
      ${fields.problem}
    </p>
    <ol class="options">
      ${fields.steps.map(
        (step) =>
          html`<li class="${step.id === fields.errorStepId ? "wrong" : ""}">
            <span class="mark">${step.id === fields.errorStepId ? "✗" : "·"}</span>
            <div>
              ${richLine(step.text)}${step.expression && html`<div class="math">${step.expression}${step.result !== undefined && ` = ${formatNumber(step.result)}`}</div>`}
            </div>
          </li>`,
      )}
    </ol>
    <p class="label">Why that step is wrong</p>
    ${richText(fields.why)}
    <p class="label">The fix</p>
    ${richText(fields.correction)}`;
}

/** Templates a saved lesson uses get their own drawing; the rest show their fields. */
function activityFields(content: ActivityStepContent): Html {
  if (content.template === "guessReveal") {
    return guessReveal(content);
  }

  if (content.template === "codeRunner") {
    return codeRunner(content);
  }

  if (content.template === "findError") {
    return findError(content);
  }

  return genericValue(content.fields);
}

/** The check every activity can end with, as the learner answers it. */
function activityCheck(check: unknown): Html {
  return check
    ? html`<div class="extra">
        <p class="tag">Then asks</p>
        ${genericValue(check)}
      </div>`
    : html``;
}

function activity(content: ActivityStepContent): Html {
  const { check, prompt } = content;
  return html`${richText(prompt)}${activityFields(content)}${activityCheck(check)}`;
}

function mathSteps(item: ScreenMathItem, language: string): Html {
  const values = Object.fromEntries(
    item.math.variables.map((variable) => [variable.name, variable.value]),
  );

  const version = withRecordedNumbers({ ...item, language, values });

  return html`${
      version &&
      html`<p class="label">Steps shown in practice</p>
        <ol class="steps">
          ${version.steps.map((step) => html`<li>${richLine(step)}</li>`)}
        </ol>`
    }
    <p class="meta">
      Numbers change per learner in practice:
      ${item.math.variables.map((variable) => `${variable.name} ${formatNumber(variable.min)} to ${formatNumber(variable.max)}`).join(", ")}
    </p>`;
}

function hook(content: StepContentByKind["hook"]): Html {
  return content.variant === "guess"
    ? html`<p class="question">${richLine(content.question)}</p>
        ${options(content.options)}
        <p class="label">Reveal</p>
        ${richText(content.reveal)}${picture(content.image)}${extra("Visual", content.visual)}`
    : html`${richText(content.text)}${picture(content.image)}${extra("Visual", content.visual)}`;
}

function explanation(content: object): Html {
  const step = parseStepContent("explanation", content);
  return html`${step.title && html`<h4>${richLine(step.title)}</h4>`}${richText(step.text)}${step.exampleLineSlot && html`<p class="meta">${step.exampleLineSlot.line ? `Everyday example: ${step.exampleLineSlot.line}` : `Idea for a personal example line: ${step.exampleLineSlot.idea}`}</p>`}${picture(step.image)}${extra("Visual", step.visual)}${extra("Explore", step.explore)}`;
}

function workedExample(content: object): Html {
  const step = parseStepContent("workedExample", content);

  return html`${step.title && html`<h4>${richLine(step.title)}</h4>`}${richText(step.problem)}
    <ol class="steps">
      ${step.steps.map((entry) => html`<li>${richLine(entry.text)}${entry.math && html`<div class="math">${richLine(`$${entry.math}$`)}</div>`}</li>`)}
    </ol>
    ${richText(step.result)}${picture(step.image)}${extra("Visual", step.visual)}`;
}

function checkStep(content: object): Html {
  const step = parseStepContent("check", content);

  return html`${richText(step.context)}
    <p class="question">${richLine(step.question)}</p>
    ${options(step.options)}${picture(step.image)}${extra("Visual", step.visual)}`;
}

function typedAnswer(content: object): Html {
  const step = parseStepContent("typedAnswer", content);

  return html`${richText(step.context)}
    <p class="question">${richLine(step.question)}</p>
    <p class="label">Sample answer</p>
    ${richText(step.sampleAnswer)}
    <p class="label">What a good answer covers</p>
    <ul>
      ${step.keyPoints.map((point) => html`<li>${richLine(point)}</li>`)}
    </ul>
    ${step.acceptedAnswers && html`<p class="meta">Accepted answers: ${step.acceptedAnswers.join(" · ")}</p>`}${extra("Visual", step.visual)}`;
}

/** The step kinds a written lesson converts to; any other kind shows its fields. */
const STEP_DRAWINGS: Partial<Record<StepKind, (content: object) => Html>> = {
  activity: (content) => activity(parseStepContent("activity", content)),
  check: checkStep,
  explanation,
  hook: (content) => hook(parseStepContent("hook", content)),
  typedAnswer,
  workedExample,
};

function teaching({ content, kind }: { content: object; kind: StepKind }): Html {
  return (STEP_DRAWINGS[kind] ?? genericValue)(content);
}

function screenSection({
  data,
  index,
  language,
  screen,
}: {
  data: ConfirmedDataTable[];
  index: number;
  language: string;
  screen: WrittenScreen;
}): Section {
  const label = `Screen ${index + 1} · ${screen.kind === "activity" ? `Activity: ${humanizeKey(screen.template)}` : (KIND_LABELS[screen.kind] ?? humanizeKey(screen.kind))}`;
  const drawn = drawScreen({ screen, tables: data });
  const converted = toStepContent(drawn.screen, { allowImage: true, language });
  const problems = [...drawn.problems, ...(converted.ok ? [] : converted.problems)];

  if (!converted.ok || problems.length > 0) {
    return {
      body: html`<p class="rejected">Production would reject this screen: ${problems.join("; ")}</p>
        ${genericValue(screen)}`,
      label,
    };
  }

  return {
    body: html`${teaching(converted)}${converted.mathItem && mathSteps(converted.mathItem, language)}`,
    label,
  };
}

function summarySection(lesson: WrittenLesson): Section {
  return {
    body: html`<ul class="ideas">
      ${lesson.summary.ideas.map((idea) => html`<li>${idea.label && html`<b>${richLine(idea.label)}</b><br />`}${richLine(idea.text)}</li>`)}
    </ul>`,
    label: "End of lesson · Summary card",
  };
}

function readInput(input: Record<string, unknown>): LessonInput & { spec: LessonSpec } {
  const lessonInput = input as LessonInput;

  const spec =
    typeof lessonInput.spec === "string"
      ? (JSON.parse(lessonInput.spec) as LessonSpec)
      : lessonInput.spec;

  return { ...lessonInput, spec };
}

function header(input: Record<string, unknown>): CaseHeader {
  const { chapterTitle, courseTitle, level, spec } = readInput(input);

  return {
    facts: [courseTitle, chapterTitle, level].filter((fact): fact is string => Boolean(fact)),
    note: html`<p>The learner should be able to: ${richLine(spec.canDo)}</p>`,
    title: spec.title,
  };
}

/** Each screen as production stores it after its repairs, so the reader sees what a learner gets. */
function sections({
  input,
  output,
}: {
  input: Record<string, unknown>;
  output: string;
}): Section[] {
  const { country, data = [], language, spec } = readInput(input);

  const lesson = repairWrittenLesson({
    country,
    language,
    lesson: JSON.parse(output) as WrittenLesson,
    spec,
  });

  return [
    ...lesson.screens.map((screen, index) => screenSection({ data, index, language, screen })),
    summarySection(lesson),
  ];
}

function rowNotes(input: Record<string, unknown>): (Html | null)[] {
  return readInput(input).spec.screens.map((screen) =>
    screen.brief
      ? html`<details class="note">
          <summary>What the plan asked for</summary>
          ${richText(screen.brief)}
        </details>`
      : null,
  );
}

export const lessonRenderer: OutputRenderer = { header, rowNotes, sections };
