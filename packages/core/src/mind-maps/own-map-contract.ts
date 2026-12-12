import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_GOAL_SOURCES } from "../goals/goal-input-limits";
import { mindMapImageSchema, mindMapOutlineSchema } from "./mind-map-contract";

export const MIND_MAP_SHARE_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const MIND_MAP_SHARE_CODE_LENGTH = 16;

export const mindMapShareCodeSchema = z
  .string()
  .regex(new RegExp(`^[${MIND_MAP_SHARE_CODE_ALPHABET}]{${MIND_MAP_SHARE_CODE_LENGTH}}$`, "u"))
  .meta({ description: "A private map's share link code" });

/** Long enough for a question or a paragraph; longer material goes in as an upload. */
const MAX_MIND_MAP_WORDS = 2000;

export const mindMapRequestInputSchema = z
  .object({
    clientKey: uuidSchema().meta({
      description:
        "A new id the client makes for each submit: the same id sent again answers with the same map and counts nothing more, and the same id with other input is a conflict",
    }),
    language: z
      .enum(SUPPORTED_LOCALES)
      .meta({ description: "The language the map is written in: the app's language" }),
    sourceIds: z
      .array(uuidSchema())
      .max(MAX_GOAL_SOURCES)
      .optional()
      .meta({
        description:
          "The learner's own uploads (`POST /v1/uploads`) to map. A map made from material is private to the learner",
      }),
    words: z
      .string()
      .trim()
      .max(MAX_MIND_MAP_WORDS)
      .optional()
      .meta({
        description:
          "What the learner typed: a topic, a question or notes. With material, what to map from it",
      }),
  })
  .strict()
  .refine((input) => Boolean(input.words) || Boolean(input.sourceIds?.length), {
    error: "A map needs words or material",
  })
  .meta({ id: "MindMapRequestInput" });

export type MindMapRequestInput = z.infer<typeof mindMapRequestInputSchema>;

export const mindMapRetryInputSchema = z
  .object({
    clientKey: uuidSchema().meta({
      description:
        "A new id the client makes for each press: the same id sent again answers with the same map and counts nothing more",
    }),
  })
  .strict()
  .meta({ id: "MindMapRetryInput" });

export type MindMapRetryInput = z.infer<typeof mindMapRetryInputSchema>;

const nearMindMapSchema = z
  .object({
    slug: z.string().meta({ description: "Its public page: GET /v1/library/mind-maps/{slug}" }),
    thumbnailUrl: z.string().nullable(),
    title: z.string(),
  })
  .meta({ id: "NearMindMap" });

const ownMindMapStatusSchema = z
  .enum(["reading", "drawing", "ready", "failed", "refused", "notDrawn"])
  .meta({
    description:
      "`reading`: the request is being read and matched with maps already made; GET it again. `drawing`: being written and drawn; `outline` is set as soon as it's written, `image` once the picture passed its word check; GET it again. `ready`: finished; `image` is null when its picture failed its check twice. `failed`: the run failed; `POST /mind-maps/{mindMapId}/retry` sends the learner's request again, words and material as first sent (a map the learner already paid for counts nothing more). `refused`: the words can't become a map. `notDrawn`: the learner's mind maps are used up and no map like it exists yet; `nearMatches` lists maps close to it, free to open",
  });

export const ownMindMapSchema = z
  .object({
    createdAt: z.iso.datetime(),
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run reading the request, once it has one: GET /generations/{generationId} for its status",
      }),
    id: uuidSchema().meta({ description: "The learner's map: GET /v1/mind-maps/{id}" }),
    image: mindMapImageSchema
      .nullable()
      .meta({ description: "Set once the picture passed its word-by-word check" }),
    nearMatches: z
      .array(nearMindMapSchema)
      .meta({ description: "Public maps close to a `notDrawn` request; empty otherwise" }),
    outline: mindMapOutlineSchema.nullable().meta({ description: "Set as soon as it's written" }),
    shareCode: z
      .string()
      .nullable()
      .meta({
        description:
          "A private map's share link code while it's shared (GET /v1/shared/mind-maps/{code}); null when not shared or public",
      }),
    slug: z
      .string()
      .nullable()
      .meta({
        description:
          "A public map's page (GET /v1/library/mind-maps/{slug}); null for a private map",
      }),
    status: ownMindMapStatusSchema,
    title: z.string().nullable().meta({ description: "The map's title, once the request is read" }),
    visibility: z
      .enum(["public", "private"])
      .nullable()
      .meta({
        description:
          "`public`: a shared map of a general topic anyone can open, written from its title alone. `private`: made from the learner's material or personal words, only they can open it unless they share its link. Null until the request is read",
      }),
    words: z
      .string()
      .nullable()
      .meta({ description: "What the learner typed, only ever returned to them" }),
  })
  .meta({ id: "OwnMindMap" });

export type OwnMindMapView = z.infer<typeof ownMindMapSchema>;

export const libraryMindMapSaveSchema = z
  .object({
    mindMapId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The learner's row for the map (`DELETE /mind-maps/{mindMapId}` takes it out of their list); null when it isn't in their list",
      }),
  })
  .meta({ id: "LibraryMindMapSave" });

export const ownMindMapsSchema = z
  .object({
    mindMaps: z
      .array(ownMindMapSchema)
      .meta({
        description:
          "The learner's maps, newest first: made, reused and saved, each map once. Refused requests and ones not drawn aren't listed",
      }),
  })
  .meta({ id: "OwnMindMaps" });

export const publicMindMapSchema = z
  .object({
    image: mindMapImageSchema
      .nullable()
      .meta({ description: "Set once the picture passed its word-by-word check" }),
    indexable: z
      .boolean()
      .meta({
        description:
          "Whether search engines may list its page: a general topic whose picture passed its check and that more than one account asked for",
      }),
    language: z.string(),
    outline: mindMapOutlineSchema.nullable().meta({ description: "Null while it's being written" }),
    slug: z.string(),
    status: z
      .enum(["drawing", "ready"])
      .meta({ description: "`drawing`: still being written or drawn. `ready`: finished" }),
    title: z.string(),
  })
  .meta({ id: "PublicMindMap" });

export type PublicMindMapView = z.infer<typeof publicMindMapSchema>;

export const sharedMindMapSchema = z
  .object({
    image: z
      .object({ height: z.int().min(1), width: z.int().min(1) })
      .nullable()
      .meta({
        description:
          "The picture's size once it passed its check: GET /v1/shared/mind-maps/{code}/image reads it",
      }),
    outline: mindMapOutlineSchema.nullable(),
    status: z.enum(["drawing", "ready"]),
    title: z.string(),
  })
  .meta({ id: "SharedMindMap" });

export type SharedMindMapView = z.infer<typeof sharedMindMapSchema>;

export const mindMapShareSchema = z
  .object({
    shareCode: z
      .string()
      .nullable()
      .meta({ description: "A private map's share link code; null for a public map" }),
    slug: z
      .string()
      .nullable()
      .meta({ description: "A public map's page, its address to share; null for a private map" }),
  })
  .meta({ id: "MindMapShare" });

export type MindMapShare = z.infer<typeof mindMapShareSchema>;
