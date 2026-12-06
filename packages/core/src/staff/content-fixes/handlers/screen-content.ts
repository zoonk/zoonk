import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { validateActivity } from "../../../library/activities/validate-activity";
import {
  ROMANIZATION_RULE,
  computedRomanizationRule,
  computesRomanization,
  isRomanizationOf,
  scriptProblem,
  toStoredRomanization,
} from "../../../library/language/_utils/romanization";
import {
  describeContentIssues,
  safeParseStepContent,
} from "../../../library/steps/contract/step-contract";
import { type Json } from "../_utils/resolved-change";

function romanizedTexts(kind: StepKind, content: Json): [text: string, romanization: unknown][] {
  if (!isJsonObject(content)) {
    return [];
  }

  if (kind === "spokenAnswer" && typeof content.targetText === "string") {
    return [[content.targetText, content.romanization]];
  }

  return kind === "fillBlank" && isJsonObject(content.romanizations)
    ? Object.entries(content.romanizations)
    : [];
}

function writtenRomanizationProblem(kind: StepKind, content: Json): string | null {
  const broken = romanizedTexts(kind, content).find(
    ([text, romanization]) =>
      typeof romanization === "string" && !isRomanizationOf({ romanization, text }),
  );

  return broken ? `"${broken[0]}": ${ROMANIZATION_RULE}` : null;
}

function computedRomanizationProblem({
  content,
  kind,
  language,
}: {
  content: Json;
  kind: StepKind;
  language: string;
}): string | null {
  const broken = romanizedTexts(kind, content).flatMap(([text, romanization]) => {
    const expected = toStoredRomanization({ language, romanization: null, text });

    return typeof romanization === "string" && romanization !== expected
      ? [{ expected, text }]
      : [];
  });

  const [first] = broken;

  return first ? `"${first.text}": ${computedRomanizationRule(first.expected)}` : null;
}

function romanizationProblem({
  content,
  kind,
  language,
}: {
  content: Json;
  kind: StepKind;
  language?: string | null;
}): string | null {
  return language && computesRomanization(language)
    ? computedRomanizationProblem({ content, kind, language })
    : writtenRomanizationProblem(kind, content);
}

function strings(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

/** The fields of a language exercise written in the language learned, and the choices it shows. */
function languageTexts(kind: StepKind, content: Json): { texts: string[]; tiles: string[] } {
  if (!isJsonObject(content)) {
    return { texts: [], tiles: [] };
  }

  if (kind === "fillBlank") {
    const tiles = [...strings(content.answers), ...strings(content.distractors)];
    const template = strings(content.template).map((text) => text.replaceAll("[BLANK]", " "));
    return { texts: [...template, ...tiles], tiles };
  }

  if (kind === "spokenAnswer") {
    return { texts: strings(content.targetText), tiles: [] };
  }

  if (kind === "typedAnswer") {
    return {
      texts: [...strings(content.acceptedAnswers), ...strings(content.sampleAnswer)],
      tiles: [],
    };
  }

  return { texts: [], tiles: [] };
}

function texts(items: unknown, key: string): string[] {
  return Array.isArray(items)
    ? items.flatMap((item) =>
        isJsonObject(item) && typeof item[key] === "string" ? [item[key]] : [],
      )
    : [];
}

/** What a language lesson's activity writes in the language learned, and the choices it shows. */
function activityTexts(content: Json): { texts: string[]; tiles: string[] } {
  const fields = isJsonObject(content) && isJsonObject(content.fields) ? content.fields : null;

  if (!fields || !isJsonObject(content)) {
    return { texts: [], tiles: [] };
  }

  if (content.template === "patternTable") {
    const choices = strings(fields.choices);
    const rows = ["answer", "blank", "label", "model"].flatMap((key) => texts(fields.rows, key));

    return {
      texts: [...strings(fields.modelWord), ...strings(fields.newWord), ...rows, ...choices],
      tiles: choices,
    };
  }

  if (content.template === "dialogueSimulator") {
    const replies = texts(fields.replies, "text");
    return { texts: [...texts(fields.lines, "text"), ...replies], tiles: replies };
  }

  return { texts: [], tiles: [] };
}

/** `language` is the lesson's language learned, which a language lesson's exercises are written in. */
export function screenContentProblem({
  content,
  kind,
  language,
}: {
  content: Json;
  kind: StepKind;
  language?: string | null;
}): string | null {
  const parsed = safeParseStepContent(kind, content);

  if (!parsed.success) {
    return `content doesn't fit a ${kind} screen: ${describeContentIssues(parsed.error).join("; ")}`;
  }

  if (kind !== "activity") {
    return (
      romanizationProblem({ content, kind, language }) ??
      (language ? scriptProblem({ language, ...languageTexts(kind, content) }) : null)
    );
  }

  const activity = validateActivity(parsed.data);

  if (!activity.ok) {
    return `content isn't a valid activity: ${activity.issues.map((issue) => issue.message).join("; ")}`;
  }

  return language ? scriptProblem({ language, ...activityTexts(content) }) : null;
}
