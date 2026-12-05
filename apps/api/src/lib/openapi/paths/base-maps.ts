import { baseMapGeometrySchema } from "@zoonk/core/library/activities/base-maps/base-map-view";
import { z } from "zod";
import { type ZodOpenApiPathsObject } from "zod-openapi";
import { notFoundResponse } from "../schemas/responses";

export const baseMapPaths = {
  "/base-maps/{baseMapId}": {
    get: {
      operationId: "getBaseMap",
      requestParams: {
        header: z.object({ "If-None-Match": z.string().optional() }),
        path: z.object({ baseMapId: z.string() }),
      },
      responses: {
        "200": {
          content: {
            "application/json": {
              schema: baseMapGeometrySchema.meta({
                description:
                  "Base-map drawing in SVG units, without geographic projection or activity places",
                id: "BaseMapGeometry",
              }),
            },
          },
          description: "The base-map drawing",
          headers: {
            "Cache-Control": { schema: { type: "string" } },
            ETag: { schema: { type: "string" } },
          },
        },
        "304": {
          description: "The cached drawing matches the current representation",
          headers: { ETag: { schema: { type: "string" } } },
        },
        "404": notFoundResponse,
      },
      security: [],
      summary: "Get a base-map drawing",
      tags: ["Library"],
    },
  },
} satisfies ZodOpenApiPathsObject;
