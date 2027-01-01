"use server";

import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type FirstLessonReply } from "@zoonk/learn/onboarding/onboarding-actions";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { getActionLocale } from "../i18n/locale";

/** Lesson 1 with what comes before it: the cap that holds it, or the setup that asks a required question. */
export async function readFirstLessonAction(
  goalId: Unchecked<string>,
  tailor?: Unchecked<boolean>,
): Promise<FirstLessonReply> {
  const result = isUuid(goalId)
    ? await getPathOnboarding({ goalId, locale: await getActionLocale(), tailor: tailor === true })
    : null;

  if (result?.status !== "ready") {
    throw new Error("Could not read onboarding");
  }

  const { onboarding } = result;

  return {
    asking: onboarding.required.length > 0 ? onboarding : null,
    firstLesson: onboarding.firstLesson,
    hold: onboarding.guide.lesson.hold,
  };
}
