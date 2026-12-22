import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_KEY_LENGTH = 200;
const MAX_REQUEST_FILES = 5;
const MAX_REQUEST_WORDS = 2000;

/** What a company's team types for a new course names it, so it's one line. */
export const MAX_COURSE_WORDS = 160;

const productLineSchema = z.object({ line: z.string(), productId: z.string() });

/**
 * What a person's request on a company's page came to, as its draft keeps it. `need` is in general
 * words; only `fileLine` is this person's.
 */
export const brandUnderstandingSchema = z.discriminatedUnion("status", [
  z.object({
    fileLine: z.string().nullable(),
    /** The need makes no sense for anyone else, so its plan is theirs alone. */
    isPersonal: z.boolean(),
    need: z.object({ summary: z.string(), title: z.string() }),
    products: z.array(productLineSchema),
    status: z.literal("helps"),
  }),
  z.object({
    fileLine: z.string().nullable(),
    need: z.object({ summary: z.string(), title: z.string() }),
    status: z.literal("beyond"),
  }),
  z.object({ status: z.literal("unclear") }),
  z.object({ status: z.literal("unsafe") }),
]);

export type BrandUnderstanding = z.infer<typeof brandUnderstandingSchema>;

export const brandRequestInputSchema = z
  .object({
    language: z
      .string()
      .min(1)
      .max(10)
      .meta({
        description: "The person's app language. One the company doesn't offer gets its main one",
      }),
    previewKey: z
      .string()
      .max(MAX_KEY_LENGTH)
      .optional()
      .meta({ description: "The private link's key, which opens a page nobody has claimed" }),
    problemId: uuidSchema()
      .optional()
      .meta({ description: "A problem the page suggests, understood at once with nothing read" }),
    replacing: uuidSchema()
      .optional()
      .meta({
        description:
          "The person's earlier request this one corrects. It's removed unless a plan came from it",
      }),
    sourceIds: z
      .array(uuidSchema())
      .max(MAX_REQUEST_FILES)
      .optional()
      .meta({
        description: "The person's own uploads, read with the words. Nobody else can open them",
      }),
    timeZone: z.string().max(MAX_KEY_LENGTH).optional(),
    words: z.string().trim().max(MAX_REQUEST_WORDS).optional(),
  })
  .refine((input) => Boolean(input.problemId ?? (input.words || input.sourceIds?.length)), {
    error: "Needs words, a file or a problem",
  })
  .meta({ id: "BrandRequestInput" });

export type BrandRequestInput = z.infer<typeof brandRequestInputSchema>;

export const planAgreedSchema = z
  .boolean()
  .optional()
  .meta({
    description:
      "The person accepted what the company sees about them, after `CONSENT_NEEDED` made the app ask. Kept for good. Ignored on a company's own site, which can't accept for them",
  });

export const brandPlanInputSchema = z
  .object({ agreed: planAgreedSchema })
  .strict()
  .meta({ id: "BrandPlanInput" });

/**
 * What the course answers. A `team` course is asked for by the company for its members alone, and
 * its `id` is its own. A job's course and the company's one course on how it works (`culture`,
 * by the company's id) are shared too, and written once in each language it offers.
 */
export type AnswerTarget =
  | { id: string; kind: "culture" | "opening"; language: string }
  | { id: string; kind: "problem" | "request" | "team" };

export const brandRequestViewSchema = z
  .object({
    answer: z
      .object({ lessons: z.array(z.string()), title: z.string() })
      .nullable()
      .meta({
        description:
          "The plan's name and its lessons' titles, in order. Null until they're named, and when there's nothing to plan",
      }),
    company: z
      .object({
        color: z.string().nullable(),
        domain: z
          .string()
          .nullable()
          .meta({
            description:
              "The website the company proved is its own, such as `acme.com`, unlike its name, which it writes itself. Null while nobody has claimed its page.",
          }),
        logo: z.string().nullable(),
        name: z.string(),
        slug: z.string(),
      })
      .meta({ description: "The company the request was brought to" }),
    fileLine: z
      .string()
      .nullable()
      .meta({
        description:
          "The one thing in the person's files that matters most for the need, with only numbers the files have. Null without one",
      }),
    files: z
      .array(z.object({ id: uuidSchema(), kind: z.enum(["document", "photo", "table"]) }))
      .meta({
        description:
          "The files sent, in their order. Their ids go back in `sourceIds` with a corrected request",
      }),
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run reading the request: stream GET /generations/{generationId}/events for `readGoal`, then `understandingReady`. Null for a suggested problem, which nothing reads, and until a run starts",
      }),
    goalId: uuidSchema()
      .nullable()
      .meta({ description: "The plan this request started, or null before it has one" }),
    id: uuidSchema(),
    language: z
      .string()
      .meta({ description: "The language it's answered in, always one the company offers" }),
    need: z
      .string()
      .nullable()
      .meta({ description: "What the person wants to get done, in general words" }),
    products: z
      .array(
        z.object({
          id: uuidSchema(),
          imageUrl: z.string().nullable(),
          line: z.string(),
          name: z.string(),
        }),
      )
      .meta({ description: "What the company offers that helps, the most helpful first" }),
    status: z
      .enum(["beyond", "failed", "helps", "reading", "unclear", "unsafe"])
      .meta({
        description:
          "`helps`: the company can help, and POST /brand-requests/{requestId}/goals starts the plan. `beyond`: nothing it offers helps. `unclear`: what's wanted can't be read from the words and files. `unsafe`: it isn't answered. `failed`: POST /brand-requests/{requestId}/generations reads it again",
      }),
    words: z.string().meta({ description: "What the person wrote, as they wrote it" }),
  })
  .meta({ id: "BrandRequest" });

export type BrandRequestView = z.infer<typeof brandRequestViewSchema>;
