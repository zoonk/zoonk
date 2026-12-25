import { z } from "zod";
import { acceptedResponse } from "./responses";

const contentWritingSchema = z
  .object({
    generationId: z
      .string()
      .meta({
        description:
          "The run writing what the request needs: stream GET /generations/{generationId}/events, then send the same request again. A failed run is retried by sending the request again",
      }),
    status: z.literal("generating"),
  })
  .meta({ id: "ContentWriting" });

export function contentWritingResponse(description: string) {
  return acceptedResponse(contentWritingSchema, description);
}
