import { type SchoolCapability } from "./access/define-school-capability";
import { seeAiHelp } from "./ai/see-ai-help";
import { changeSchoolLook, seeSchoolLook } from "./schools/school-look";
import {
  answerGivenLesson,
  finishLesson,
  keepLessonClock,
  keepLessonPlace,
  openNextLesson,
  startLesson,
} from "./work/play-lesson";
import { seeGivenLesson, seeGivenWork, seeLessonWorks, seeNextLesson } from "./work/see-lesson";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [
  answerGivenLesson,
  changeSchoolLook,
  finishLesson,
  keepLessonClock,
  keepLessonPlace,
  openNextLesson,
  seeAiHelp,
  seeGivenLesson,
  seeGivenWork,
  seeLessonWorks,
  seeNextLesson,
  seeSchoolLook,
  startLesson,
];
