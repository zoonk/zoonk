import {
  agreeToLetStudentsIn,
  keepSchoolEmail,
  nameColleague,
  sayWhereYouTeach,
} from "./ask-admission";
import { askAnotherColleague, writeColleagueAgain } from "./ask-colleague-again";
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
