import guides from "@zoonk/core/fixtures/practice-guides.json";
import { type PlayableActivityStep } from "@zoonk/core/lesson-player/playable-lesson";
import { practiceGuideSchema } from "@zoonk/core/library/activities/guide/guide-contract";
import { stepContentSchemas } from "@zoonk/core/library/steps/contract/step-contract";
import { entry } from "./preview-entry";
import { activityStep } from "./preview-steps";

/** The same practices the native apps are tested on, as the API sends them. */
export const practiceEntries = Object.entries(guides).map(([name, { language, step }]) =>
  entry({
    group: "Practice",
    id: `practice-${name}`,
    label: name,
    lesson: { language },
    screen: (id): PlayableActivityStep => ({
      ...activityStep({ content: stepContentSchemas.activity.parse(step.content), id }),
      guide: practiceGuideSchema.parse(step.guide),
    }),
  }),
);
