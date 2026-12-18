import { z } from "zod";
import { shapesSchema } from "../../activities/templates/shapes";
import { getSituationShapeIssues } from "../../simulations/situation-shape";
import { type CaseContent, caseContentSchema } from "./chapter-case-content";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "./content-schemas";
import {
  MAX_MOVES,
  MAX_OPS,
  MAX_TURNS,
  MIN_MOVES,
  factSchema,
  inputSchema,
  moveSchema,
  operationSchema,
  quantitySchema,
  recordSchema,
  situationNameSchema,
  situationPredicateSchema,
  type unitSchema,
  worldSchema,
} from "./situation-parts";
import { questionBasisSchema } from "./teaching-steps";

export {
  type SituationOperation,
  type SituationPredicate,
  situationNameSchema,
  worldIdFromTitle,
} from "./situation-parts";

const MAX_BEATS = 12;
const MAX_LINES = 3;
const MAX_RULE_PARTS = 3;
const MAX_OPTIONS = 4;
const MAX_READINGS = 4;

const lineSchema = z.object({ speaker: labelSchema, text: explanationSchema }).strict();

const beatSchema = z
  .object({
    id: idSchema,
    lines: z.array(lineSchema).max(MAX_LINES).optional(),
    moves: uniqueIdsSchema(moveSchema, { max: MAX_MOVES, min: MIN_MOVES }),
    prompt: promptSchema.describe("The instruction: role, goal and stakes, as the screen's title"),
    turn: z.int().min(0),
  })
  .strict();

const outcomeSchema = z
  .object({
    basis: questionBasisSchema,
    check: z
      .enum(["eachTurn", "end"])
      .describe("eachTurn: the first turn it holds ends that way; end: read once all turns ran"),
    id: idSchema,
    kind: z.enum(["bite", "sound", "neutral"]).describe("bite is the loss the situation teaches"),
    text: explanationSchema.describe(
      "What happened, as a fact from the run, true of every run that ends here, a twist's included. {turn} names the turn it happened; {name} a quantity's or fact's value then. Every number is a {name}, never written out",
    ),
    title: promptSchema.describe("Fills {turn} and {name} like `text`"),
    when: situationPredicateSchema
      .optional()
      .describe("Left out on the last outcome: any other end"),
  })
  .strict();

const readingSchema = z
  .object({
    id: idSchema,
    label: labelSchema,
    negative: labelSchema
      .optional()
      .describe("How a value below zero reads, with {value} for its size, e.g. falta {value}"),
    quantity: situationNameSchema,
    turn: z.int().min(0).optional().describe("The turn it's read after; left out reads the end"),
  })
  .strict();

const choiceSchema = z
  .object({
    beat: idSchema,
    inputs: z.record(z.string(), z.number()),
    move: idSchema,
    tagged: z
      .boolean()
      .optional()
      .describe(
        "On the tempting path: a move that, flipped to the sound path's, flips the outcome",
      ),
  })
  .strict();

export type SituationChoice = z.output<typeof choiceSchema>;

const factOverridesSchema = z.record(
  z.string(),
  z.union([z.number(), z.array(z.number()).min(1).max(MAX_TURNS)]),
);

const ruleSlotSchema = z
  .object({
    actions: uniqueIdsSchema(
      z
        .object({
          id: idSchema,
          input: inputSchema,
          label: labelSchema,
          ops: z.array(operationSchema).min(1).max(MAX_OPS),
        })
        .strict(),
      { max: MAX_RULE_PARTS, min: 1 },
    ),
    id: idSchema,
    practice: z
      .object({ choices: z.array(choiceSchema).min(1), facts: factOverridesSchema.optional() })
      .strict()
      .describe("A separate case the rule runs on, never the lesson's own run"),
    prompt: promptSchema,
    readout: z
      .object({
        reading: idSchema,
        text: optionTextSchema.describe("With {value}, e.g. Com a regra, março fica em {value}"),
      })
      .strict(),
    triggers: uniqueIdsSchema(
      z.object({ id: idSchema, label: labelSchema, move: idSchema }).strict(),
      { max: MAX_RULE_PARTS, min: 1 },
    ),
    words: z
      .object({
        afterAmount: labelSchema.optional().describe("e.g. no 1º mês"),
        beforeAction: labelSchema.describe("e.g. vou"),
        beforeTrigger: labelSchema.describe("e.g. Quando eu"),
      })
      .strict()
      .describe("The sentence's own words around its chips and amount"),
  })
  .strict();

const twistSchema = z.discriminatedUnion("kind", [
  z
    .object({
      choices: z.array(choiceSchema).min(1).describe("The moves the twist plays for the learner"),
      facts: factOverridesSchema,
      id: idSchema,
      kind: z.literal("predict"),
      options: uniqueIdsSchema(
        z.object({ id: idSchema, text: optionTextSchema, value: z.number() }).strict(),
        { max: MAX_OPTIONS, min: 2 },
      ),
      prompt: promptSchema,
      reading: idSchema.describe(
        "The reading the learner predicts, which its feedback shows: a real count or amount in the situation's own unit, never a number standing for a category",
      ),
    })
    .strict(),
  z
    .object({
      accept: z.array(idSchema).min(1).describe("Outcomes a plan may end in to pass"),
      facts: factOverridesSchema,
      id: idSchema,
      kind: z.literal("plan"),
      prompt: promptSchema,
    })
    .strict(),
]);

const viewSchema = z.discriminatedUnion("kind", [
  z
    .object({
      fact: situationNameSchema.describe("Bars per turn shown while deciding, e.g. free money"),
      factLabel: labelSchema,
      kind: z.literal("ledger"),
      quantity: situationNameSchema.describe("Bars per turn after the run"),
      quantityLabel: labelSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("conversation"),
      readings: z.array(idSchema).min(1).max(MAX_READINGS).describe("Rows shown with the outcome"),
    })
    .strict(),
  z
    .object({ ...shapesSchema.shape, kind: z.literal("drawing") })
    .strict()
    .describe(
      "The situation drawn, for a subject to see (light, motion, space, shapes, a body, a circuit): expressions over quantity and fact ids and `turn`, so each screen draws the state it shows",
    ),
]);

const situationShapeSchema = z
  .object({
    beats: uniqueIdsSchema(beatSchema, { max: MAX_BEATS, min: 1 }),
    eachTurn: z
      .object({
        end: z.array(operationSchema).max(MAX_OPS),
        start: z.array(operationSchema).max(MAX_OPS),
      })
      .strict(),
    facts: uniqueIdsSchema(factSchema, { min: 0 }),
    id: idSchema,
    outcomes: uniqueIdsSchema(outcomeSchema, { min: 2 }),
    paths: z
      .object({ sound: z.array(choiceSchema).min(1), tempting: z.array(choiceSchema).min(1) })
      .strict(),
    quantities: uniqueIdsSchema(quantitySchema, { min: 1 }),
    readings: uniqueIdsSchema(readingSchema, { min: 1 }),
    records: uniqueIdsSchema(recordSchema, { min: 0 }),
    ruleSlots: uniqueIdsSchema(ruleSlotSchema, { max: 1, min: 0 }),
    turns: z
      .array(
        z
          .object({
            label: labelSchema.describe("Short, under a bar: jan"),
            name: labelSchema.describe("In a sentence: março"),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_TURNS),
    twists: uniqueIdsSchema(twistSchema, { min: 1 }),
    view: viewSchema,
    wayBack: z
      .object({
        afterBite: promptSchema,
        afterSound: promptSchema,
        readings: z.array(idSchema).min(1).max(MAX_READINGS),
      })
      .strict(),
    world: worldSchema.optional(),
  })
  .strict();

export const situationSchema = situationShapeSchema.superRefine((situation, context) => {
  for (const issue of getSituationShapeIssues(situation)) {
    context.addIssue({ code: "custom", message: issue.message, path: issue.path });
  }
});

export type Situation = z.output<typeof situationShapeSchema>;
export type SituationUnit = z.output<typeof unitSchema>;
export type SituationBeat = Situation["beats"][number];
export type SituationMove = SituationBeat["moves"][number];
export type SituationInput = SituationMove["inputs"][number];
type SituationOutcome = Situation["outcomes"][number];
export type SituationReading = Situation["readings"][number];
export type SituationRecord = Situation["records"][number];
export type SituationTwist = Situation["twists"][number];
export type SituationFactValues = z.output<typeof factOverridesSchema>;

type SituationEngineMove = Pick<SituationMove, "id" | "inputs" | "ops">;
type SituationEngineBeat = { id: string; moves: readonly SituationEngineMove[]; turn: number };

type SituationEngineOutcome = Partial<Pick<SituationOutcome, "check" | "when">> & { id: string };

/** What the reducer reads: a lesson's situation, or a chapter case through `caseSituation`. */
export type SituationEngine = Pick<
  Situation,
  "eachTurn" | "facts" | "quantities" | "records" | "ruleSlots" | "turns"
> & { beats: readonly SituationEngineBeat[]; outcomes: readonly SituationEngineOutcome[] };

const screenSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("run") })
    .strict()
    .describe("Decide, then see the consequence"),
  z
    .object({ kind: z.literal("wayBack") })
    .strict()
    .describe("Back to the causal move; Before / Now"),
  z.object({ kind: z.literal("rule"), slot: idSchema }).strict(),
  z
    .object({ kind: z.literal("twist"), twist: idSchema })
    .strict()
    .describe("The graded check"),
]);

/**
 * One screen of a lesson's situation. Every `simulation` step of a lesson carries the same
 * `situation`, so each screen plays and grades on its own; only `twist` records a verdict.
 */
export const situationContentSchema = z
  .object({ screen: screenSchema, situation: situationSchema })
  .strict()
  .superRefine((content, context) => {
    const { screen, situation } = content;

    if (screen.kind === "rule" && !situation.ruleSlots.some((slot) => slot.id === screen.slot)) {
      context.addIssue({
        code: "custom",
        message: `Unknown rule slot "${screen.slot}"`,
        path: ["screen", "slot"],
      });
    }

    if (screen.kind === "twist" && !situation.twists.some((twist) => twist.id === screen.twist)) {
      context.addIssue({
        code: "custom",
        message: `Unknown twist "${screen.twist}"`,
        path: ["screen", "twist"],
      });
    }
  });

export const simulationContentSchema = z.union([situationContentSchema, caseContentSchema]);

export type SimulationContent = z.output<typeof simulationContentSchema>;
export type SituationContent = z.output<typeof situationContentSchema>;

export function isCaseContent(content: SimulationContent): content is CaseContent {
  return content.screen.kind === "case";
}
