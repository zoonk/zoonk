import {
  agreeToLetStudentsIn,
  askAnotherColleague,
  keepSchoolEmail,
  nameColleague,
  sayWhereYouTeach,
  writeColleagueAgain,
} from "./ask-admission";
import { stopAnswering } from "./colleague";
import { seeAdmission } from "./see-admission";

/** How a teacher alone lets their own students log in. */
export const ADMISSION_CAPABILITIES = [
  agreeToLetStudentsIn,
  askAnotherColleague,
  keepSchoolEmail,
  nameColleague,
  sayWhereYouTeach,
  seeAdmission,
  stopAnswering,
  writeColleagueAgain,
];
