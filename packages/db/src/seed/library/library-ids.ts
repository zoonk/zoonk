import { type SeedLanguage } from "../_utils/localize";
import { seedId } from "../_utils/seed-id";

export const libraryIds = {
  blueprint: (exam: string, language: SeedLanguage) => seedId(`blueprint:${exam}:${language}`),
  chapter: (course: string, chapter: string, language: SeedLanguage) =>
    seedId(`chapter:${course}:${chapter}:${language}`),
  course: (course: string, language: SeedLanguage) => seedId(`course:${course}:${language}`),
  dataTable: (key: string) => seedId(`dataTable:${key}`),
  exam: (exam: string) => seedId(`exam:${exam}`),
  item: (course: string, item: string, language: SeedLanguage) =>
    seedId(`item:${course}:${item}:${language}`),
  lesson: (course: string, lesson: string, language: SeedLanguage) =>
    seedId(`lesson:${course}:${lesson}:${language}`),
  skill: (course: string, skill: string, language: SeedLanguage) =>
    seedId(`skill:${course}:${skill}:${language}`),
  source: (source: string) => seedId(`source:${source}`),
  step: (course: string, lesson: string, key: number | string, language: SeedLanguage) =>
    seedId(`step:${course}:${lesson}:${key}:${language}`),
} as const;
