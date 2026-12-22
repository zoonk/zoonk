import { PRACTICE_PROMPT_CHARACTERS } from "@zoonk/ai/tasks/_utils/screen-length";
import { type DataObservation } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { promptSchema, stepImageRequestSchema } from "../steps/contract/content-schemas";
import { type ActivityAnswer, submittedControls } from "./activity-answer-schema";
import { type ActivityExpectedAnswer } from "./activity-expected-answer";
import { type ActivityReadings } from "./activity-readings";
import {
  type ActivityCheck,
  type ActivityCheckKind,
  type ActivityTolerance,
  activityCheckSchema,
  activityDataSchema,
  practiceSchema,
  writtenActivityDataSchema,
  writtenPracticeSchema,
} from "./activity-schemas";
import { type ExpressionRange } from "./expression/sample-expression";

export type ActivityIssueCode =
  | "answerMismatch"
  | "checkNotAllowed"
  | "formulaFails"
  | "inconsistentFields"
  | "invalidSchema"
  | "missingCheck"
  | "missingDataSource"
  | "missingInteraction"
  | "programFails"
  | "unboundDataSource"
  | "unknownAsset"
  | "unknownTemplate";

export type ActivityIssue = { code: ActivityIssueCode; message: string; path: string };

export type ActivityCheckTarget = {
  inputs: Readonly<Record<string, number>>;
  output: string | null;
};

export type ActivityFormula = {
  expression: string;
  path: string;
  ranges: readonly ExpressionRange[];
};

type NumericCheck = Extract<ActivityCheck, { kind: "numeric" }>;

export type CheckContent<TFields> = {
  fields: TFields;
  check?: ActivityCheck;
  image?: unknown;
  data?: z.output<typeof activityDataSchema>;
  practice?: z.output<typeof practiceSchema>;
  prompt?: string;
};

type NumericReading = {
  answer: ActivityAnswer;
  check: NumericCheck;
  language: string;
  value: number;
};

/** `readings`: what the result draws that the answer doesn't already hold. */
type AnswerState<T> = { answerText?: string; complete: boolean; readings?: T; valid: boolean };

type Exploration<T> = AnswerState<T> & { readings: T };

type PracticeCues<TFields> = { fields: TFields; lines: string[]; locale: string; prompt: string };

type ActivityTemplateHooks<TFields, T> = {
  cueProblem?: (cues: PracticeCues<TFields>) => string | null;
  controls?: {
    formatReading?: (
      fields: TFields,
      reading: NumericReading,
    ) => { answerText: string | null; correctAnswer: string | null } | undefined;
    solution: (
      fields: TFields,
      check: NumericCheck,
      purpose: "hints" | "reveal",
    ) => { name: string; value: number }[];
    submit: (fields: TFields, inputs: Record<string, number>, check: NumericCheck) => number | null;
  };
  retry?: (fields: TFields, answer: ActivityAnswer) => ActivityAnswer | null;
  verifyCheck?: (content: CheckContent<TFields>) => ActivityIssue[];
  readAnswer?: (fields: TFields, answer: ActivityAnswer) => AnswerState<T> | null | undefined;
  read?: (fields: TFields, inputs: Readonly<Record<string, number>>) => Exploration<T> | null;
  expected?: (fields: TFields, submitted?: ActivityAnswer) => ActivityExpectedAnswer | null;
  formulas?: (fields: TFields) => ActivityFormula[];
  value?: (fields: TFields, target: ActivityCheckTarget) => number | null;
  verify?: (fields: TFields) => ActivityIssue[];
};

type FieldsRule<TFields> = boolean | ((fields: TFields) => boolean);

/** The published cells of a confirmed table, in the order `count` lists the values they fill. */
export type DrawnCells = {
  cells: readonly DataObservation[];
  language: string;
  unit: string | null;
};

type DataDrawing<TFields> = {
  acceptsCategories?: boolean;
  instructions?: string;
  count: (fields: TFields) => number;
  fill: (fields: TFields, drawn: DrawnCells) => TFields;
  problems?: (fields: TFields, drawn: DrawnCells) => string[];
};

type ReadingsFor<TId extends string> = Extract<ActivityReadings, { kind: TId }>;

type ActivityTemplateDefinition<
  TId extends string,
  TFields extends z.ZodType,
> = ActivityTemplateHooks<z.output<TFields>, ReadingsFor<TId>> & {
  presentation: { exercise: string; result: string };
  deferrable?: boolean;
  requiresPractice?: boolean;
  /** Filled by core alone: no prompt offers it, and its practice needs no written hints. */
  writtenBy?: "code";
  checks: readonly ActivityCheckKind[];
  checksFor?: (fields: z.output<TFields>) => readonly ActivityCheckKind[];
  choicesNeedValues?: FieldsRule<z.output<TFields>>;
  description: string;
  /** Without it, the data a template shows can only be an example (`{ isExample: true }`). */
  drawsData?: DataDrawing<z.output<TFields>>;
  fields: TFields;
  writtenFields?: z.ZodType<z.output<TFields>>;
  id: TId;
  minTolerance?: ActivityTolerance;
  needsData: FieldsRule<z.output<TFields>>;
};

function applyRule<TFields>(rule: FieldsRule<TFields>, fields: TFields | null): boolean {
  if (typeof rule === "boolean") {
    return rule;
  }

  return fields !== null && rule(fields);
}

function withoutUnowedData<TContent extends { data?: unknown; fields?: unknown }>(
  content: TContent,
  showsData: (fields: unknown) => boolean,
): TContent {
  return content.data === undefined || showsData(content.fields)
    ? content
    : { ...content, data: undefined };
}

const exampleDataSchema = z.object({ isExample: z.literal(true) }).strict();

function buildContentSchema<TId extends string, TFields extends z.ZodType>(
  id: TId,
  fields: TFields,
) {
  return z
    .object({
      check: activityCheckSchema,
      data: activityDataSchema.optional(),
      fields,
      image: stepImageRequestSchema.optional(),
      practice: practiceSchema.optional(),
      prompt: promptSchema,
      template: z.literal(id),
    })
    .strict();
}

function buildExploreSchema<TId extends string, TFields extends z.ZodType>(
  id: TId,
  fields: TFields,
) {
  return z
    .object({ data: activityDataSchema.optional(), fields, template: z.literal(id) })
    .strict();
}

export function defineActivityTemplate<const TId extends string, TFields extends z.ZodType>(
  definition: ActivityTemplateDefinition<TId, TFields>,
) {
  const {
    checksFor,
    cueProblem,
    controls,
    retry,
    readAnswer,
    verifyCheck,
    choicesNeedValues = false,
    drawsData,
    expected,
    fields,
    formulas,
    needsData,
    read,
    value,
    verify,
    writtenFields = fields,
    ...meta
  } = definition;

  function parseFields(input: unknown): z.output<TFields> | null {
    const parsed = fields.safeParse(input);
    return parsed.success ? parsed.data : null;
  }

  const showsData = (input: unknown): boolean => applyRule(needsData, parseFields(input));

  return {
    ...meta,
    acceptsCategories: drawsData?.acceptsCategories,
    allowedChecks: (input: unknown): readonly ActivityCheckKind[] => {
      const parsed = parseFields(input);
      return parsed === null || !checksFor ? meta.checks : checksFor(parsed);
    },
    choicesNeedValues: (input: unknown): boolean =>
      applyRule(choicesNeedValues, parseFields(input)),
    computeExpected: (
      input: unknown,
      submitted?: ActivityAnswer,
    ): ActivityExpectedAnswer | null => {
      const parsed = parseFields(input);
      return parsed === null || !expected ? null : expected(parsed, submitted);
    },
    computeValue: (input: unknown, target: ActivityCheckTarget): number | null => {
      const parsed = parseFields(input);
      return parsed === null || !value ? null : value(parsed, target);
    },
    content: buildContentSchema(definition.id, fields).overwrite((content) =>
      withoutUnowedData(content, showsData),
    ),
    controls: controls && {
      formatReading: (input: unknown, reading: NumericReading) => {
        const parsed = controls.formatReading && parseFields(input);
        return parsed ? controls.formatReading?.(parsed, reading) : undefined;
      },
      solution: (input: unknown, check: NumericCheck, purpose: "hints" | "reveal") => {
        const parsed = parseFields(input);
        return parsed ? controls.solution(parsed, check, purpose) : undefined;
      },
      submit: (input: unknown, inputs: Record<string, number>, check: NumericCheck) => {
        const parsed = parseFields(input);
        return parsed ? controls.submit(parsed, inputs, check) : null;
      },
    },
    cueProblem: (cues: PracticeCues<unknown>) => {
      const parsed = cueProblem && parseFields(cues.fields);
      return parsed && cueProblem ? cueProblem({ ...cues, fields: parsed }) : null;
    },
    dataInstructions: drawsData?.instructions,
    deferrable: definition.deferrable ?? false,
    drawData: (input: unknown, drawn: DrawnCells): DrawnFields | null => {
      const parsed = parseFields(input);

      if (parsed === null || !drawsData) {
        return null;
      }

      if (drawsData.count(parsed) !== drawn.cells.length) {
        return {
          fields: input,
          problems: [
            `Its data shows ${drawsData.count(parsed)} values but names ${drawn.cells.length} cells: name one cell per value, in order.`,
          ],
        };
      }

      const problems = drawsData.problems?.(parsed, drawn) ?? [];

      return { fields: problems.length > 0 ? input : drawsData.fill(parsed, drawn), problems };
    },
    drawsData: Boolean(drawsData),
    explore: buildExploreSchema(definition.id, fields).overwrite((content) =>
      withoutUnowedData(content, showsData),
    ),
    fields,
    listFormulas: (input: unknown): ActivityFormula[] => {
      const parsed = parseFields(input);
      return parsed === null || !formulas ? [] : formulas(parsed);
    },
    mayShowData: needsData !== false,
    read: (
      input: unknown,
      inputs: Readonly<Record<string, number>>,
    ): Exploration<ReadingsFor<TId>> | null => {
      const parsed = parseFields(input);
      return parsed && read ? read(parsed, inputs) : null;
    },
    readAnswer: (
      input: unknown,
      answer: ActivityAnswer,
    ): AnswerState<ReadingsFor<TId>> | null | undefined => {
      if (!read && !readAnswer) {
        return;
      }

      const parsed = parseFields(input);

      if (!parsed) {
        return null;
      }

      if (readAnswer) {
        return readAnswer(parsed, answer);
      }

      const inputs = submittedControls(answer);
      return read && inputs ? read(parsed, inputs) : null;
    },
    retry: (input: unknown, answer: ActivityAnswer) => {
      const parsed = retry && parseFields(input);
      return parsed && retry ? retry(parsed, answer) : null;
    },
    showsData,
    verifyCheck: (content: CheckContent<unknown>) => {
      const parsed = verifyCheck && parseFields(content.fields);
      return parsed && verifyCheck ? verifyCheck({ ...content, fields: parsed }) : [];
    },
    verifyFields: (input: unknown): ActivityIssue[] => {
      const parsed = parseFields(input);
      return parsed === null || !verify ? [] : verify(parsed);
    },
    writtenByCode: definition.writtenBy === "code",
    writtenContent: buildContentSchema(definition.id, writtenFields).extend({
      data: (drawsData ? writtenActivityDataSchema : exampleDataSchema).optional(),
      practice: writtenPracticeSchema,
      prompt: aimForCharacters(promptSchema, PRACTICE_PROMPT_CHARACTERS),
    }),
  };
}

type DrawnFields = { fields: unknown; problems: string[] };
