import guides from "@zoonk/core/fixtures/practice-guides.json";
import { type PlayableActivityStep } from "@zoonk/core/lesson-player/playable-lesson";
import {
  type PracticeGuide,
  practiceGuideSchema,
} from "@zoonk/core/library/activities/guide/guide-contract";
import { stepContentSchemas } from "@zoonk/core/library/steps/contract/step-contract";
import { activityStep } from "../preview/preview-steps";

type PracticeName = keyof typeof guides;

/** A practice as the API sends it, or with only the turns a learner missed. */
export function practiceStep(
  name: PracticeName,
  { missed, ...step }: { id?: string; missed?: readonly string[] } = {},
): PlayableActivityStep & { guide: PracticeGuide } {
  const { content, guide } = guides[name].step;
  const { turns, ...rest } = practiceGuideSchema.parse(guide);

  return {
    ...activityStep({ content: stepContentSchemas.activity.parse(content), ...step }),
    guide: { ...rest, turns: turns.filter(({ id }) => missed?.includes(id) ?? true) },
  };
}
