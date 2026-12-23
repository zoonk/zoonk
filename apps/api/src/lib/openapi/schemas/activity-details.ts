import { baseMapViewSchema } from "@zoonk/core/library/activities/base-maps/base-map-view";
import { codeLanguageDescriptorSchema } from "@zoonk/core/library/activities/programs/code-language-contract";
import { playScoreSchema } from "@zoonk/core/library/instruments/play-score-contract";

/** What a step carries beside its activity's content, for a canvas to draw without rules of its own. */
export const activityDetails = {
  baseMap: baseMapViewSchema
    .nullable()
    .meta({
      description:
        "The map identifier and projected places for a mapExplorer activity; geometry is available from /base-maps/{baseMapId}. Null for other activities",
      id: "ActivityBaseMap",
    }),
  codeLanguage: codeLanguageDescriptorSchema
    .nullable()
    .optional()
    .meta({
      description: "The code runner or tracer's language and default file name, if present",
    }),
  score: playScoreSchema.optional(),
};
