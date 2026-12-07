import { researchResultSchema } from "@/workflows/research/research-result";
import {
  examEditionSchema,
  examStructureSchema,
  topicFrequencySchema,
} from "@zoonk/core/library/exams/blueprint-contract";
import {
  MAX_PASTED_TEXT_LENGTH,
  reusePolicySchema,
  sourceReadStatusSchema,
} from "@zoonk/core/library/sources/source-contract";
import { LearnerSourceOrigin, LibraryVisibility, SourceKind } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { staffApprovalField } from "./staff-approval";
import { uploadRequestSchema } from "./upload-request";
import { generationResourceSchema } from "./workflows";

const MAX_TITLE_LENGTH = 200;
const MAX_FILE_NAME_LENGTH = 1000;
const MAX_RESEARCH_UPLOADS = 5;
const MAX_LINK_LENGTH = 2000;

const languageSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .meta({
    description: "The learner's language code, used when a document doesn't state its own",
    examples: ["pt"],
  });

const reusePolicyResourceSchema = reusePolicySchema.meta({
  description:
    "Whether past exam questions from the source may be quoted, with the terms that say so",
  id: "SourceReusePolicy",
});

export const sourcePathParamsSchema = z
  .object({ sourceId: uuidSchema().meta({ description: "Source ID" }) })
  .meta({ id: "SourcePathParams" });

export const examBlueprintPathParamsSchema = z
  .object({ blueprintId: uuidSchema().meta({ description: "Exam blueprint ID" }) })
  .meta({ id: "ExamBlueprintPathParams" });

export const researchPathParamsSchema = z
  .object({ researchId: z.string().trim().min(1).meta({ description: "Research run ID" }) })
  .meta({ id: "ResearchPathParams" });

export const sourceResourceSchema = z
  .object({
    fetchedAt: z.iso.datetime(),
    id: uuidSchema(),
    kind: z.enum(SourceKind),
    language: z.string(),
    mimeType: z.string().nullable(),
    publisher: z.string().nullable(),
    readStatus: sourceReadStatusSchema,
    reusePolicy: reusePolicyResourceSchema.nullable(),
    title: z.string(),
    url: z
      .string()
      .nullable()
      .meta({ description: "Where the publisher offers it; null for private uploads" }),
    validUntil: z.iso.datetime().nullable().meta({ description: "When it's checked again" }),
    visibility: z
      .enum(LibraryVisibility)
      .meta({ description: "Public sources are shared; private uploads are only their owner's" }),
  })
  .meta({ id: "Source" });

export const uploadTokenRequestSchema = z
  .object({
    payload: z.object({
      clientPayload: z.string().nullable(),
      multipart: z.boolean(),
      pathname: z
        .string()
        .min(1)
        .meta({
          description:
            "Must be directly inside `sources/{userId}/`, the learner's own folder, and new for each file. Printable ASCII only: Zoonk's apps name the file with a random UUID and its extension, and send its original name as `fileName` to `POST /v1/uploads`. The name can't contain `/`, `\\`, `%`, `?` or `#`, or end with a space.",
        }),
    }),
    type: z.literal("blob.generate-presigned-url"),
  })
  .meta({
    description: "The body Vercel Blob's client `uploadPresigned()` sends to its `handleUploadUrl`",
    id: "UploadTokenRequest",
  });

export const uploadTokenResponseSchema = z
  .object({
    presignedUrlPayload: z
      .object({
        delegationToken: z.string(),
        params: z.record(z.string(), z.string()),
        signature: z.string(),
      })
      .meta({
        description:
          "Signs one `PUT` of this file to the private store: `uploadPresigned()` sends it, or send the file to Blob's API with these values as query parameters",
      }),
    type: z.literal("blob.generate-presigned-url"),
  })
  .meta({ id: "UploadToken" });

const uploadOptionsSchema = {
  goalId: uuidSchema().nullish().meta({ description: "The goal the material is for" }),
  language: languageSchema,
  title: z.string().trim().max(MAX_TITLE_LENGTH).nullish(),
};

export const createUploadRequestSchema = z
  .discriminatedUnion("kind", [
    z.object({
      ...uploadOptionsSchema,
      fileName: z
        .string()
        .trim()
        .max(MAX_FILE_NAME_LENGTH)
        .nullish()
        .meta({
          description:
            "The file's name on the learner's device. Titles the source when `title` is empty; an empty name is ignored.",
        }),
      kind: z.literal("file"),
      pathname: z.string().min(1).meta({ description: "The uploaded blob's pathname" }),
    }),
    z.object({
      ...uploadOptionsSchema,
      kind: z.literal("link"),
      url: z
        .url({ protocol: /^https?$/u })
        .max(MAX_LINK_LENGTH)
        .meta({ description: "A public web page or PDF the learner pasted, read once as text" }),
    }),
    z.object({
      ...uploadOptionsSchema,
      kind: z.literal("text"),
      text: z.string().trim().min(1).max(MAX_PASTED_TEXT_LENGTH),
    }),
  ])
  .meta({ id: "CreateUploadRequest" });

export const uploadResourceSchema = z
  .object({
    checkingVisibility: z
      .boolean()
      .meta({ description: "True while the app checks whether its publisher made it public" }),
    source: sourceResourceSchema,
  })
  .meta({ id: "Upload" });

export const learnerSourcesQuerySchema = z
  .object({
    goalId: uuidSchema()
      .optional()
      .meta({ description: "Only the material this goal of the learner's reads" }),
  })
  .meta({ id: "LearnerSourcesQuery" });

export const learnerSourcesResponseSchema = z
  .object({
    sources: z.array(
      z.object({
        addedAt: z.iso.datetime(),
        goalIds: z
          .array(uuidSchema())
          .meta({
            description:
              "The learner's goals that read it, oldest link first; one source can serve several goals",
          }),
        origin: z.enum(LearnerSourceOrigin),
        source: sourceResourceSchema,
      }),
    ),
  })
  .meta({ id: "LearnerSources" });

export const changeNoticesQuerySchema = z
  .object({ goalId: uuidSchema() })
  .meta({ id: "SourceChangeNoticesQuery" });

export const changeNoticesResponseSchema = z
  .object({
    notices: z.array(
      z.object({
        createdAt: z.iso.datetime(),
        examBlueprintId: uuidSchema().nullable(),
        fields: z.array(z.string()),
        id: uuidSchema(),
        message: z.string().meta({ description: "One line for Today, in the source's language" }),
        sourceId: uuidSchema(),
      }),
    ),
  })
  .meta({ id: "SourceChangeNotices" });

export const examBlueprintResourceSchema = z
  .object({
    board: z.string().nullable(),
    country: z.string(),
    edition: examEditionSchema.omit({ check: true }).meta({ id: "ExamEdition" }),
    examDate: z.iso.datetime().nullable(),
    id: uuidSchema(),
    language: z.string(),
    name: z.string(),
    registrationEndsAt: z.iso.datetime().nullable(),
    role: z.string().nullable(),
    source: z
      .object({
        fetchedAt: z.iso.datetime(),
        id: uuidSchema(),
        kind: z.enum(SourceKind),
        publisher: z.string().nullable(),
        reusePolicy: reusePolicyResourceSchema.nullable(),
        title: z.string(),
        url: z.string().nullable(),
      })
      .nullable()
      .meta({ description: "The notice the blueprint was read from" }),
    structure: examStructureSchema.meta({ id: "ExamStructure" }),
    topicFrequency: topicFrequencySchema.meta({ id: "ExamTopicFrequency" }),
    updatedAt: z.iso.datetime(),
  })
  .meta({
    description:
      "An exam's canonical blueprint. Every fact cites the passage of the source it was read from.",
    id: "ExamBlueprint",
  });

export const createResearchRequestSchema = z
  .object({
    goalId: uuidSchema(),
    sourceIds: z
      .array(uuidSchema())
      .max(MAX_RESEARCH_UPLOADS)
      .optional()
      .meta({
        description:
          "The learner's own uploads to read instead of searching, such as the notice research asked for",
      }),
  })
  .meta({ id: "CreateResearchRequest" });

export const researchResourceSchema = z
  .object({
    id: z.string().min(1).meta({ description: "Research run ID" }),
    result: researchResultSchema
      .nullable()
      .meta({
        description:
          "Set once the run completed; null again once the run's data passes storage retention (days after it ended)",
      }),
    status: generationResourceSchema.shape.status,
  })
  .meta({ id: "Research" });

export const goalUploadRequestResponseSchema = z
  .object({
    request: uploadRequestSchema
      .nullable()
      .meta({ description: "Null when research needs nothing from the learner" }),
  })
  .meta({ id: "GoalUploadRequest" });

export const freshnessCommandRequestSchema = z
  .object({
    approval: staffApprovalField,
    command: z
      .enum(["checkNow", "readAgain", "stop"])
      .meta({
        description:
          "`checkNow` reads a notice or source again only when its document changed; `readAgain` reads an exam's stored notice again with today's instructions, even unchanged (the only way a stored reading is redone; exams only); `stop` ends its checks",
      }),
    target: z.discriminatedUnion("kind", [
      z.object({ examBlueprintId: uuidSchema(), kind: z.literal("exam") }),
      z.object({ kind: z.literal("source"), sourceId: uuidSchema() }),
    ]),
  })
  .meta({ id: "FreshnessCommandRequest" });

export const freshnessCommandResponseSchema = z
  .object({
    status: z
      .enum(["started", "stopped"])
      .meta({
        description:
          "A check or a reading started, or no more checks until a learner's goal needs the exam or source again",
      }),
  })
  .meta({ id: "FreshnessCommand" });

const materialCitationSchema = z
  .object({
    page: z.int().min(1).nullable().meta({ description: "Null for material without pages" }),
    title: z.string(),
    unit: z.enum(["page", "section", "slide"]),
  })
  .meta({ id: "MaterialCitation" });

export const materialQuestionAnswerSchema = z
  .object({
    answer: z.string(),
    citations: z.array(materialCitationSchema),
    found: z
      .boolean()
      .meta({
        description: "False when the material doesn't cover the question; the answer says so",
      }),
  })
  .meta({ id: "MaterialQuestionAnswer" });
