import { z } from "zod";

const CLIENT_FEATURES_HEADER = "Zoonk-Client-Features";

const studyClientFeaturesHeaderSchema = z.object({
  [CLIENT_FEATURES_HEADER]: z
    .string()
    .optional()
    .describe(
      "A comma-separated list of supported client features. The map-review token enables exam-eve mind map reviews.",
    ),
});

export const studyClientFeaturesParams = { header: studyClientFeaturesHeaderSchema };

export function showsMapReview(request: Request): boolean {
  return (
    request.headers
      .get(CLIENT_FEATURES_HEADER)
      ?.split(",")
      .some((feature) => feature.trim() === "map-review") ?? false
  );
}
