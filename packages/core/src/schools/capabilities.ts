import { type SchoolCapability } from "./access/define-school-capability";
import { seeAiHelp } from "./ai/see-ai-help";
import { askToCorrectAlert, listAlerts, saveHealthNote } from "./people/health-notes";
import { seeContract } from "./plans/see-contract";
import {
  addSchoolToNetwork,
  joinNetwork,
  leaveNetwork,
  removeSchoolFromNetwork,
} from "./schools/join-network";
import { changeSchoolCrest, changeSchoolLook, seeSchoolLook } from "./schools/school-look";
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
  addSchoolToNetwork,
  answerGivenLesson,
  askToCorrectAlert,
  changeSchoolCrest,
  changeSchoolLook,
  finishLesson,
  joinNetwork,
  keepLessonClock,
  keepLessonPlace,
  leaveNetwork,
  listAlerts,
  openNextLesson,
  removeSchoolFromNetwork,
  saveHealthNote,
  seeAiHelp,
  seeContract,
  seeGivenLesson,
  seeGivenWork,
  seeLessonWorks,
  seeNextLesson,
  seeSchoolLook,
  startLesson,
];
