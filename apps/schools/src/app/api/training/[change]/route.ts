import { changeRoute } from "@/lib/change-route";
import {
  answerTraining,
  finishTraining,
  keepTrainingClock,
  keepTrainingPlace,
  startTraining,
} from "@zoonk/core/schools/training/play-training";

/** What a teacher does in a lesson of their own, each by its capability's own name. */
export const POST = changeRoute("trainingRoute", [
  answerTraining,
  finishTraining,
  keepTrainingClock,
  keepTrainingPlace,
  startTraining,
]);
