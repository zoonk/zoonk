import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import {
  type IconClaim,
  claimLessonIcons,
  drawLessonIcon,
  releaseLessonIcon,
} from "@zoonk/core/library/icons/lesson-icon-library";
import {
  type PickedIcon,
  linkLessonIcons,
  pickLessonIcons,
} from "@zoonk/core/library/marks/lesson-icons";
import {
  type LessonIconRequest,
  type TaggedLesson,
  tagLessonMarks,
} from "@zoonk/core/library/marks/tag-lesson-marks";

export async function tagLessonMarksStep(input: {
  analytics?: AiGenerationContext;
  lessonId: string;
  wait?: CallWait;
}): Promise<TaggedLesson | null> {
  "use step";

  return tagLessonMarks(input);
}

export async function pickLessonIconsStep(input: {
  analytics?: AiGenerationContext;
  requests: LessonIconRequest[];
  wait?: CallWait;
}): Promise<PickedIcon[]> {
  "use step";

  return pickLessonIcons(input);
}

/** Its own step, so a retried drawing reads the claim from the run instead of claiming again. */
export async function claimLessonIconsStep(
  input: Parameters<typeof claimLessonIcons>[0],
): Promise<IconClaim[]> {
  "use step";

  return claimLessonIcons(input);
}

/** One icon per step, so a failed drawing retries alone without drawing the others again. */
export async function drawLessonIconStep(input: {
  analytics?: AiGenerationContext;
  iconId: string;
  need: IconNeed;
}): Promise<boolean> {
  "use step";

  return drawLessonIcon(input);
}

export async function releaseLessonIconStep(iconId: string): Promise<void> {
  "use step";

  await releaseLessonIcon(iconId);
}

export async function linkLessonIconsStep(input: {
  lessonId: string;
  picked: { iconId: string | null; name: string }[];
}): Promise<void> {
  "use step";

  await linkLessonIcons(input);
}
