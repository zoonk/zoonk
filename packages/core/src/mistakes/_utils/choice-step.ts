import { type PlayableTeachingStepOf } from "../../lesson-player/playable-lesson";

/** A question with no lesson behind it, played, graded and explained as a lesson's own check. */
export function toChoiceStep({
  context,
  id,
  options,
  question,
  skillId,
}: {
  context?: string;
  id: string;
  options: readonly { isCorrect: boolean; reason: string; text: string }[];
  question: string;
  skillId: string | null;
}): PlayableTeachingStepOf<"check"> {
  return {
    citation: null,
    content: {
      basis: null,
      ...(context && { context }),
      options: options.map((option, index) => ({ ...option, id: `option-${index}` })),
      question,
    },
    id,
    image: null,
    imagePending: false,
    kind: "check",
    marks: null,
    position: 0,
    skillId,
  };
}
