import {
  mindMapRequestInputSchema,
  mindMapShareSchema,
  ownMindMapSchema,
  ownMindMapsSchema,
  publicMindMapSchema,
  sharedMindMapSchema,
} from "@zoonk/core/mind-maps/own-map-contract";
import { z } from "zod";
import {
  mindMapCodePathParamsSchema,
  mindMapPathParamsSchema,
  mindMapSlugPathParamsSchema,
  sharedMindMapImageQuerySchema,
} from "../schemas/own-mind-maps";
import {
  conflictResponse,
  guestRefusalResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY, PUBLIC_SECURITY } from "../security";

const TAGS = ["Mind maps"];

const ownMindMapEnvelopeSchema = z
  .object({ mindMap: ownMindMapSchema })
  .meta({ id: "OwnMindMapEnvelope" });

const ownErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export const ownMindMapPaths = {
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
  "/mind-maps": {
    get: {
      description:
        "The learner's own maps, newest first: the maps they made, the public maps their requests reused and the ones they saved, each map once, with what's still being read or drawn. Requests that made no map (refused, or not drawn for lack of allowance) aren't listed; `GET /mind-maps/{mindMapId}` still answers for them.",
      operationId: "listOwnMindMaps",
      responses: {
        "200": {
          content: { "application/json": { schema: ownMindMapsSchema } },
          description: "The learner's maps",
        },
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List the learner's own mind maps",
      tags: TAGS,
    },
    post: {
      description:
        "Makes a mind map of what the learner typed or of their own material, when they ask (never on a screen view); guests can call it. Typed words are read first by one small AI call (counted as small AI help, `resource: assist`), which decides whether they're a general topic or personal: a general topic's map is shared with everyone who asks for it and is written from its title alone, never the learner's words; a personal one, and any map of material (`sourceIds`), stays private to the learner. A topic is matched with the maps already made: an existing map, or a public chapter's finished map, opens free. Only a map nobody has drawn counts toward the learner's mind maps (`resource: mindMap`), claimed before it's drawn; when their mind maps are used up the request ends `notDrawn` with the closest maps, instead of being refused. A map of material counts when it's sent. Words that are exactly the title of a public map already made answer at once (200). Otherwise the answer is 202 and the client follows the map with `GET /mind-maps/{mindMapId}` every 3 seconds while it's `reading` or `drawing`. The same `clientKey` sent again answers with the same map and counts nothing more.",
      operationId: "createMindMap",
      requestBody: {
        content: { "application/json": { schema: mindMapRequestInputSchema } },
        required: true,
      },
      responses: {
        "200": {
          content: { "application/json": { schema: ownMindMapEnvelopeSchema } },
          description: "The map is ready, or the request already ended",
        },
        "202": {
          content: { "application/json": { schema: ownMindMapEnvelopeSchema } },
          description: "The request is being read or its map drawn",
          headers: z.object({
            Location: z
              .string()
              .optional()
              .meta({
                description:
                  "The run's status URL, once it has one: GET /generations/{generationId}",
              }),
          }),
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "402": {
          ...paymentRequiredResponse,
          description:
            "The free plan's small AI help or, for material, its mind maps are used up (`USAGE_LIMIT_REACHED`; Plus has more)",
        },
        "403": guestRefusalResponse,
        "409": {
          ...conflictResponse,
          description: "This `clientKey` was already sent with other words, material or language",
        },
        "422": {
          ...unprocessableEntityResponse,
          description:
            "`MATERIAL_UNAVAILABLE`: ids in `sourceIds` name none of the learner's uploads, listed in `details.sourceIds`. Nothing is saved or counted",
        },
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Make a mind map",
      tags: TAGS,
    },
  },
  "/mind-maps/{mindMapId}": {
    delete: {
      description:
        "Takes the map out of the learner's list. A public map nobody owns stays for everyone else. A private map of theirs is deleted with its picture, outline and share link; the material it was made from stays in their library.",
      operationId: "deleteOwnMindMap",
      requestParams: { path: mindMapPathParamsSchema },
      responses: { "204": { description: "Removed" }, ...ownErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Delete one of the learner's mind maps",
      tags: TAGS,
    },
    get: {
      description:
        "One of the learner's maps: its state while it's read and drawn, then the finished map, at the same address. The outline comes as soon as it's written and the picture once its words passed their check. Another account's map isn't found, private or not. Uncached.",
      operationId: "getOwnMindMap",
      requestParams: { path: mindMapPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: ownMindMapSchema } },
          description: "The learner's map",
        },
        ...ownErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get one of the learner's mind maps",
      tags: TAGS,
    },
  },
  "/mind-maps/{mindMapId}/share": {
    delete: {
      description:
        "Stops sharing a private map: its link, picture, thumbnail and download stop opening at once. Sharing it again makes a new link. Nothing to stop for a public map.",
      operationId: "stopSharingMindMap",
      requestParams: { path: mindMapPathParamsSchema },
      responses: { "204": { description: "Not shared" }, ...ownErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Stop sharing a mind map",
      tags: TAGS,
    },
    post: {
      description:
        "The address to share a map: a public map's `slug`, or for a private map a share link code (`GET /shared/mind-maps/{code}`), made once and kept until sharing stops. Anyone with the code sees the map's title, outline and picture, never who made it or the material it came from.",
      operationId: "shareMindMap",
      requestParams: { path: mindMapPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: mindMapShareSchema } },
          description: "The address to share",
        },
        ...ownErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Share a mind map",
      tags: TAGS,
    },
  },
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
