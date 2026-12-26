import {
  findUntold,
  finishLanguage,
  nameLanguage,
  openStaleLessons,
} from "@zoonk/core/teams/languages/write-language";
import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";

export async function nameLanguageStep(input: Parameters<typeof nameLanguage>[0]) {
  "use step";
  return nameLanguage(input);
}

export async function openStaleLessonsStep(course: PointCourse) {
  "use step";
  return openStaleLessons(course);
}

export async function findUntoldStep(input: Parameters<typeof findUntold>[0]) {
  "use step";
  return findUntold(input);
}

export async function finishLanguageStep(input: Parameters<typeof finishLanguage>[0]) {
  "use step";
  return finishLanguage(input);
}
