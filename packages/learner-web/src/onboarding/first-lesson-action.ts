"use server";

import { type FirstLessonReply } from "@zoonk/learn/onboarding/onboarding-actions";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { readSetup } from "./read-setup";

/** Lesson 1 with what comes before it: the cap that holds it, or the setup that asks a required question. */
export async function readFirstLessonAction(
  goalId: Unchecked<string>,
  tailor?: Unchecked<boolean>,
): Promise<FirstLessonReply> {
  const setup = isUuid(goalId) ? await readSetup({ goalId, tailor: tailor === true }) : null;

  if (!setup) {
    throw new Error("Could not read onboarding");
  }

  const { asking, onboarding } = setup;

  return { asking, firstLesson: onboarding.firstLesson, hold: onboarding.guide.lesson.hold };
}
