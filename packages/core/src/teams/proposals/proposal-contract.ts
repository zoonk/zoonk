import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { everyMonthsSchema, givenBySchema } from "../giving/_utils/give-contract";
import { proposedPathSchema } from "../path/path-contract";

const MAX_TASK = 300;
const MAX_MESSAGE = 1000;
const MAX_GROUPS = 200;
const MAX_REASON = 1000;
const MAX_KEY = 100;

/** Teams, or everybody. There's nowhere to name a person: an AI that isn't told who works there can't pick one. */
const toSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("everyone") }),
  z.strictObject({
    groupIds: z
      .array(uuidSchema())
      .min(1)
      .max(MAX_GROUPS)
      .meta({ description: "The teams' ids, from get_workplace" }),
    kind: z.literal("teams"),
  }),
]);

export type ProposedTo = z.output<typeof toSchema>;

const taskWordsSchema = z.string().trim().min(1).max(MAX_TASK);

const whatSchema = z.discriminatedUnion("kind", [
  z
    .strictObject({ kind: z.literal("newCourse") })
    .meta({
      description: "The course that batchId makes. Every lesson of it has to be sent whole",
    }),
  z.strictObject({ kind: z.literal("training"), trainingId: uuidSchema() }),
  z.strictObject({ kind: z.literal("situation"), situationId: uuidSchema() }),
  z.strictObject({ kind: z.literal("language"), language: z.enum(SUPPORTED_LOCALES) }),
  z.strictObject({ kind: z.literal("task"), words: taskWordsSchema }),
  z.strictObject({ kind: z.literal("meeting"), words: taskWordsSchema }),
]);

export const giveSchema = z.strictObject({
  by: givenBySchema
    .default(null)
    .meta({
      description:
        "One day for everybody, or so many days after each one starts there. null: no day",
    }),
  everyMonths: everyMonthsSchema
    .default(null)
    .meta({ description: "Comes back after this many months. null: once" }),
  to: toSchema,
  what: whatSchema,
  whoeverJoins: z
    .boolean()
    .default(false)
    .meta({ description: "true: whoever joins those teams later gets it too" }),
});

export const messageSchema = z.strictObject({
  about: z.strictObject({ id: uuidSchema(), kind: z.enum(["situation", "training"]) }),
  to: toSchema,
  words: z.string().trim().min(1).max(MAX_MESSAGE),
});

export const situationSchema = z.strictObject({
  channels: z
    .array(z.enum(["phone", "chat"]))
    .min(1)
    .default(["phone", "chat"]),
  page: practicePageSchema,
});

/** What an AI asked for besides lessons, in the order it's applied: a conversation, a first month, giving and a message. */
export const payloadSchema = z.object({
  give: giveSchema.nullable().default(null),
  message: messageSchema.nullable().default(null),
  path: proposedPathSchema.nullable().default(null),
  reason: z.string().default(""),
  situation: situationSchema.nullable().default(null),
});

export type ProposalPayload = z.output<typeof payloadSchema>;

type PartName = "give" | "message" | "path" | "situation";

const ORDER = ["situation", "path", "give", "message"] as const satisfies readonly PartName[];

export function listParts(payload: ProposalPayload): PartName[] {
  return ORDER.filter((name) => payload[name] !== null);
}

/** Whoever runs the company decides what reaches people. Lessons and conversations are whoever writes them. */
export function reachesPeople(payload: ProposalPayload): boolean {
  return payload.give !== null || payload.message !== null;
}

const KINDS = { give: "give", message: "reminder", path: "path", situation: "situation" } as const;

export function toProposalKind(payload: ProposalPayload) {
  const [first] = listParts(payload);
  return first ? KINDS[first] : ("lessons" as const);
}

/** What an AI sends to ask for something besides lessons. */
export const proposalInput = z
  .strictObject({
    batchId: uuidSchema()
      .optional()
      .meta({
        description:
          "What propose_changes answered, so its lessons and this are read and approved on one page",
      }),
    give: giveSchema.optional(),
    message: messageSchema
      .optional()
      .meta({
        description: "Goes to whoever in those teams still has it to do, in their working hours",
      }),
    path: proposedPathSchema
      .optional()
      .meta({
        description:
          "A new person's first month, day by day. Once approved it's saved, and a person gives it to whoever joins",
      }),
    reason: z
      .string()
      .trim()
      .min(1)
      .max(MAX_REASON)
      .meta({ description: "Why, for whoever approves it" }),
    requestKey: z
      .string()
      .trim()
      .min(1)
      .max(MAX_KEY)
      .meta({ description: "Any id of yours for this request, so a retry never asks twice" }),
    situation: situationSchema
      .optional()
      .meta({
        description:
          "A conversation to practice. Once approved it's a draft: a person has it tested before anybody gets it",
      }),
  })
  .refine(({ give, message, path, situation }) => give || message || path || situation, {
    error: "Ask for at least one of give, message, path or situation.",
  });
