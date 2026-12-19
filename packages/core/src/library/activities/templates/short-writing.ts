import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import {
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { type ActivityAnswer } from "../activity-answer-schema";
import { type CheckContent, defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";

export const WRITING_LIMIT = 240;
const MAX_CRITERIA = 4;

function plainText(text: string) {
  return text
    .split("\n")
    .map((line) => toPlainLine(line))
    .join("\n");
}

const writingText = optionTextSchema.overwrite(plainText);

const part = z.strictObject({
  id: z.string().regex(/^[a-z][a-zA-Z0-9]{0,39}$/u),
  label: labelSchema.overwrite(plainText),
  original: writingText.optional(),
  sample: writingText,
});

const fieldsSchema = z.strictObject({
  criteria: z
    .array(z.strictObject({ observed: writingText, suggestion: writingText }))
    .min(2)
    .max(MAX_CRITERIA),
  parts: uniqueIdsSchema(part, { max: 2, min: 1 }),
  situation: promptSchema.overwrite(plainText),
  stretch: writingText,
});

type Fields = z.output<typeof fieldsSchema>;

function writingKey(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]/gu, "");
}

function sources(fields: Fields) {
  return [fields.situation, ...fields.parts.map((item) => item.original ?? "")];
}

function copied(fields: Fields, text: string) {
  const normalized = writingKey(text);
  const lines = sources(fields);

  return [lines.join(" "), ...lines].some((source) =>
    [source, ...source.split(/[.!?。！？\n]/u)].some((line) => writingKey(line) === normalized),
  );
}

export function readWriting(fields: Fields, answer: ActivityAnswer | null) {
  const pairs = answer?.kind === "assignment" ? answer.pairs : {};

  const parts = fields.parts.map(({ id }) => ({
    id,
    text: Object.hasOwn(pairs, id) ? (pairs[id] ?? "") : "",
  }));

  const attempted = parts.filter(
    ({ text }) => /\p{L}.*[\p{L}\p{N}]/u.test(writingKey(text)) && !copied(fields, text),
  );

  const valid =
    answer?.kind === "assignment" &&
    Object.keys(pairs).every((key) => parts.some(({ id }) => id === key)) &&
    parts.every(({ text }) => text.length <= WRITING_LIMIT);

  const distinct = new Set(attempted.map(({ text }) => writingKey(text))).size;

  return {
    complete: valid && distinct === parts.length,
    readings: { kind: "shortWriting" as const, parts },
    remaining: parts.length - distinct,
    valid,
  };
}

function writingIssues({ fields, practice, prompt }: CheckContent<Fields>) {
  const visible = [
    ...sources(fields),
    ...fields.parts.map((item) => item.label),
    prompt,
    practice?.bridge.title,
    practice?.bridge.text,
    ...(practice?.hints.map((hint) => hint.text) ?? []),
  ].map((text) => writingKey(text ?? ""));

  const samples = fields.parts.map(({ sample }) => writingKey(sample));

  if (
    samples.some((sample) => sample.length < 2 || visible.some((text) => text.includes(sample)))
  ) {
    return [
      issue(
        "answerMismatch",
        "fields.parts",
        "Keep each sample distinct from the case, prompt, bridge and hints.",
      ),
    ];
  }

  return [];
}

export const shortWritingTemplate = defineActivityTemplate({
  checks: ["explore"],
  description:
    "Write or revise a short text in your own words. Compose a message for a reader or explain how specific evidence supports an interpretation in one or two sentences. One or two labeled parts, up to 240 characters each. Explore accepts original attempts and gives one observation and a revision suggestion against the lesson’s criteria. Use for wording or supported explanations, not oral delivery, extended essays, translations or questions with a single right answer.",
  fields: fieldsSchema,
  id: "shortWriting",
  needsData: false,
  presentation: {
    exercise:
      "Situation, labels and optional originals. Each text box starts empty. The learner must compose their own text.",
    result:
      "Submitted writing with feedback selected using criteria and stretch, or the sample and explanation when feedback is unavailable. Samples and criteria are never visible before submission.",
  },
  preview: true,
  readAnswer: (fields, answer) => {
    const state = readWriting(fields, answer);
    return { ...state, answerText: state.readings.parts.map(({ text }) => text).join("\n") };
  },
  retry: (_, answer) => answer,
  verify: (fields) => {
    const { parts, criteria } = fields;

    const example = readWriting(fields, {
      kind: "assignment",
      pairs: Object.fromEntries(parts.map(({ id, sample }) => [id, sample])),
    });

    const texts = [
      fields.situation,
      fields.stretch,
      ...parts.flatMap(({ label, original }) =>
        original === undefined ? [label] : [label, original],
      ),
      ...criteria.flatMap(({ observed, suggestion }) => [observed, suggestion]),
    ];

    if (
      !example.valid ||
      !example.complete ||
      texts.some((text) => !writingKey(text)) ||
      new Set(parts.map(({ label }) => writingKey(label))).size !== parts.length ||
      new Set(criteria.map(({ observed }) => writingKey(observed))).size !== criteria.length
    ) {
      return [
        issue(
          "inconsistentFields",
          "fields",
          "Use distinct labels and criteria, nonempty text and a possible original answer for each part.",
        ),
      ];
    }

    return [];
  },
  verifyCheck: writingIssues,
});
