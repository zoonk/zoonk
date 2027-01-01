import { askForLessons } from "./ask-for-missing";
import { addToPath, givePaths } from "./give-paths";
import { seeClassPaths } from "./see-class-paths";
import { seeNextStop } from "./see-next-stop";
import { seePathNeeds } from "./see-path-needs";
import { seeStopQuestions } from "./see-stop-questions";
import { seeStudentSkill } from "./see-student-skill";
import { seeStudentWork } from "./see-student-work";

export const PATH_CAPABILITIES = [
  addToPath,
  askForLessons,
  givePaths,
  seeClassPaths,
  seeNextStop,
  seePathNeeds,
  seeStopQuestions,
  seeStudentSkill,
  seeStudentWork,
];
