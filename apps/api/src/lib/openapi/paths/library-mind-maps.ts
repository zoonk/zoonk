import {
  libraryMindMapSaveSchema,
  publicMindMapSchema,
  sharedMindMapSchema,
} from "@zoonk/core/mind-maps/own-map-contract";
import { z } from "zod";
import {
  mindMapCodePathParamsSchema,
  mindMapSlugPathParamsSchema,
  sharedMindMapImageQuerySchema,
} from "../schemas/own-mind-maps";
import {
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY, PUBLIC_SECURITY } from "../security";
import { ownErrors, ownMindMapEnvelopeSchema } from "./own-mind-maps";

const TAGS = ["Mind maps"];

/** Public maps by slug, anyone's to open, which a learner can keep in their list. */
export const libraryMindMapPaths = {
  "/library/mind-maps/{slug}": {
    get: {
      description:
        "A public map of a general topic, anyone's to open, signed in or not: its title, outline and picture. `indexable` says whether search engines may list its page. Private maps have no slug.",
      operationId: "getLibraryMindMap",
      requestParams: { path: mindMapSlugPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: publicMindMapSchema } },
          description: "The public map",
        },
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a public mind map",
      tags: TAGS,
    },
  },
  "/library/mind-maps/{slug}/save": {
    get: {
      description:
        "Whether a public map is in the learner's list, by its slug: their row for it, or null. Reads that one map only, so a public map's page can ask after it shows. Uncached.",
      operationId: "getSavedLibraryMindMap",
      requestParams: { path: mindMapSlugPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: libraryMindMapSaveSchema } },
          description: "The learner's row for the map, or null",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get whether a public mind map is saved",
      tags: TAGS,
    },
    post: {
      description:
        "Keeps a public map in the learner's list (`GET /mind-maps`). Free; saving it again changes nothing.",
      operationId: "saveLibraryMindMap",
      requestParams: { path: mindMapSlugPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: ownMindMapEnvelopeSchema } },
          description: "The learner's row for the map",
        },
        ...ownErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Save a public mind map",
      tags: TAGS,
    },
  },
};

/** Private maps their owner shared by link, for anyone with the code. */
export const sharedMindMapPaths = {
  "/shared/mind-maps/{code}": {
    get: {
      description:
        "A private map someone shared by link, for anyone with the code: its title, outline and the picture's size (`GET /shared/mind-maps/{code}/image` reads it). Never who made it, what they typed or the material it came from. Not found once sharing stops. Not for indexing.",
      operationId: "getSharedMindMap",
      requestParams: { path: mindMapCodePathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: sharedMindMapSchema } },
          description: "The shared map",
        },
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a shared mind map",
      tags: TAGS,
    },
  },
  "/shared/mind-maps/{code}/image": {
    get: {
      description:
        "A shared private map's picture, full size or its thumbnail, or as a file to save. Read through the code on every request (`Cache-Control: private, no-cache` with an `ETag`), so it stops opening once sharing stops.",
      operationId: "getSharedMindMapImage",
      requestParams: {
        header: z.object({
          "if-none-match": z
            .string()
            .optional()
            .meta({ description: "The ETag of the copy you have" }),
        }),
        path: mindMapCodePathParamsSchema,
        query: sharedMindMapImageQuerySchema,
      },
      responses: {
        "200": { content: { "image/webp": { schema: z.file() } }, description: "The picture" },
        "304": { description: "Your copy is current" },
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a shared mind map's picture",
      tags: TAGS,
    },
  },
};
