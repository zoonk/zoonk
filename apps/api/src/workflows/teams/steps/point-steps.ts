import { listOwedCourses, openChangedCourses } from "@zoonk/core/teams/documents/changed-document";
import { linkPickedDocuments } from "@zoonk/core/teams/documents/link-picked-documents";
import { giveRulesToLessons } from "@zoonk/core/teams/trainings/points/give-rules";
import {
  endCheck,
  listPointsToPlace,
  placePoints,
} from "@zoonk/core/teams/trainings/points/place-points";
import { countUnreadPicks, listPointBatches } from "@zoonk/core/teams/trainings/points/point-pages";
import {
  type PointCourse,
  askQuestions,
  findPointCourse,
  readPointBatch,
  savePoints,
} from "@zoonk/core/teams/trainings/points/read-points";
import { listPickedDocuments } from "@zoonk/core/teams/trainings/training-need";

export async function findPointCourseStep(courseId: string) {
  "use step";
  return findPointCourse(courseId);
}

export async function openChangedCoursesStep(input: Parameters<typeof openChangedCourses>[0]) {
  "use step";
  return openChangedCourses(input);
}

export async function listOwedCoursesStep(organizationId: string) {
  "use step";
  return listOwedCourses(organizationId);
}

export async function countUnreadPicksStep({ organizationId, trainingId }: PointCourse) {
  "use step";
  const documentIds = await listPickedDocuments({ organizationId, trainingId });
  return countUnreadPicks({ documentIds, organizationId });
}

export async function linkPickedDocumentsStep(input: Parameters<typeof linkPickedDocuments>[0]) {
  "use step";
  return linkPickedDocuments(input);
}

export async function listPointBatchesStep(course: PointCourse) {
  "use step";
  return listPointBatches(course);
}

export async function readPointBatchStep(input: Parameters<typeof readPointBatch>[0]) {
  "use step";
  return readPointBatch(input);
}

export async function savePointsStep(input: Parameters<typeof savePoints>[0]) {
  "use step";
  return savePoints(input);
}

export async function giveRulesToLessonsStep(input: Parameters<typeof giveRulesToLessons>[0]) {
  "use step";
  return giveRulesToLessons(input);
}

export async function askQuestionsStep(input: Parameters<typeof askQuestions>[0]) {
  "use step";
  return askQuestions(input);
}

export async function listPointsToPlaceStep(course: PointCourse) {
  "use step";
  return listPointsToPlace(course);
}

export async function placePointsStep(input: Parameters<typeof placePoints>[0]) {
  "use step";
  return placePoints(input);
}

export async function endCheckStep(input: Parameters<typeof endCheck>[0]) {
  "use step";
  return endCheck(input);
}
