import { challengeVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { z } from "zod";
import { getChallengeGraphIssues } from "../../challenges/challenge-graph";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "./content-schemas";

const MIN_CHOICES = 2;

const CHALLENGE_CHOICE_QUALITIES = ["strong", "fair", "weak"] as const;

const messageSchema = z.object({ from: idSchema, text: explanationSchema }).strict();

const metricSchema = z
  .object({ label: labelSchema, note: optionTextSchema.optional(), value: labelSchema })
  .strict();

const panelSchema = z
  .object({
    metrics: z.array(metricSchema).min(1),
    note: optionTextSchema.optional(),
    title: optionTextSchema.optional(),
  })
  .strict();

const teamSlotSchema = z
  .object({ ai: z.boolean(), expertise: optionTextSchema, id: idSchema, role: labelSchema })
  .strict();

const noteSchema = z
  .object({ example: optionTextSchema.optional(), text: explanationSchema })
  .strict();

const timeJumpSchema = z.object({ label: labelSchema, panel: panelSchema.optional() }).strict();

const choiceSchema = z
  .object({
    id: idSchema,
    next: idSchema,
    note: noteSchema,
    quality: z.enum(CHALLENGE_CHOICE_QUALITIES),
    replies: z.array(messageSchema),
    text: optionTextSchema,
    timeJump: timeJumpSchema.optional(),
  })
  .strict();

const nodeSchema = z
  .object({
    choices: uniqueIdsSchema(choiceSchema, { min: MIN_CHOICES }),
    id: idSchema,
    messages: z.array(messageSchema),
    prompt: promptSchema,
    visual: challengeVisualSchema.optional(),
  })
  .strict();

const endingSchema = z.object({ id: idSchema, outcome: explanationSchema }).strict();

const challengeShapeSchema = z
  .object({
    endings: uniqueIdsSchema(endingSchema, { min: 1 }),
    mission: explanationSchema,
    nodes: uniqueIdsSchema(nodeSchema, { min: 1 }),
    panels: z.array(panelSchema),
    setting: labelSchema,
    startNodeId: idSchema,
    team: uniqueIdsSchema(teamSlotSchema, { min: 1 }),
    title: promptSchema,
  })
  .strict();

export type ChallengeContent = z.output<typeof challengeShapeSchema>;
export type ChallengeNode = ChallengeContent["nodes"][number];
export type ChallengeChoice = ChallengeNode["choices"][number];
export type ChallengeEnding = ChallengeContent["endings"][number];
export type ChallengeTeamSlot = ChallengeContent["team"][number];

type StoredRecord = Record<string, unknown>;

function isStoredRecord(value: unknown): value is StoredRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readLegacyNote(notes: unknown): StoredRecord | undefined {
  const list = Array.isArray(notes) ? notes.filter((note) => isStoredRecord(note)) : [];
  const picked = list.find((note) => note.kind === "improve") ?? list[0];

  if (!picked) {
    return undefined;
  }

  const { kind: _kind, skill: _skill, ...note } = picked;
  return note;
}

function readLegacyChoice(choice: unknown): unknown {
  if (!isStoredRecord(choice) || !("notes" in choice)) {
    return choice;
  }

  const { effects: _effects, notes, ...rest } = choice;
  return { ...rest, note: readLegacyNote(notes) };
}

function readLegacyNode(node: unknown): unknown {
  return isStoredRecord(node) && Array.isArray(node.choices)
    ? { ...node, choices: node.choices.map((choice) => readLegacyChoice(choice)) }
    : node;
}

/**
 * Stored cases keep the old shape (a variant, a deadline, meters and skills; choices with meter
 * effects and a list of notes) until the after-release migration rewrites them. Delete this then.
 */
export function readLegacyChallenge(value: unknown): unknown {
  if (!isStoredRecord(value) || !Array.isArray(value.nodes)) {
    return value;
  }

  const {
    deadline: _deadline,
    meters: _meters,
    skills: _skills,
    variant: _variant,
    ...rest
  } = value;

  return { ...rest, nodes: value.nodes.map((node) => readLegacyNode(node)) };
}

export const challengeContentSchema = challengeShapeSchema.superRefine((content, context) => {
  for (const problem of getChallengeGraphIssues(content)) {
    context.addIssue({ code: "custom", message: problem.message, path: problem.path });
  }
});
