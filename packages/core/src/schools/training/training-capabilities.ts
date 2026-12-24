import { type SchoolCapability } from "../access/define-school-capability";
import {
  answerTraining,
  finishTraining,
  keepTrainingClock,
  keepTrainingPlace,
  startTraining,
} from "./play-training";
import {
  listTrainingHours,
  seeTraining,
  seeTrainingLesson,
  seeTrainingStart,
} from "./see-training";

export const TRAINING_CAPABILITIES: readonly SchoolCapability[] = [
  answerTraining,
  finishTraining,
  keepTrainingClock,
  keepTrainingPlace,
  listTrainingHours,
  seeTraining,
  seeTrainingLesson,
  seeTrainingStart,
  startTraining,
];
