import "server-only";
import { prisma } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { cacheLife, cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { findAreaSubject } from "../mocks/mock-options";
import { toMockStructure } from "../mocks/mock-structure";

export type SharedExam = {
  examBlueprintId: string;
  /** What each skill is asked under, in the notice's own words. */
  skills: { skillId: string; subject: string; topics: string[] }[];
  structure: ExamStructure;
};

/**
 * An exam learners prepare for on Zoonk, as its notice was read: its shape, and which part of it asks each
 * skill. Null until somebody prepared for it in the language it's sat in.
 */
export async function getSharedExam({
  country,
  language,
  names,
}: {
  country: string;
  language: string;
  names: string[];
}): Promise<SharedExam | null> {
  "use cache";
  cacheLife("hours");

  const spoken = getBaseLanguage(language);

  const row = await prisma.examBlueprint.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { id: true },
    where: {
      // One run the same everywhere may belong to no country.
      country: { in: [country, ANY_COUNTRY] },
      language: spoken,
      name: { in: names, mode: "insensitive" },
      ownerId: null,
      role: null,
      skillGraphs: { some: { language: spoken } },
      visibility: "public",
    },
  });

  return row && getSharedExamById({ examBlueprintId: row.id, language: spoken });
}

/** The same exam, for a test that was drafted from it. */
export async function getSharedExamById({
  examBlueprintId,
  language,
}: {
  examBlueprintId: string;
  language: string;
}): Promise<SharedExam | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(getExamBlueprintCacheTag(examBlueprintId));

  const [blueprint, own] = await Promise.all([
    loadLearnerBlueprint({ examBlueprintId, language }),
    prisma.examSkillGraph.findUnique({
      where: { blueprintLanguage: { examBlueprintId, language } },
    }),
  ]);

  if (!blueprint || blueprint.ownerId !== null || !own) {
    return null;
  }

  const { edition, structure: official } = readLearnerExamContent(blueprint);

  const structure = toMockStructure({
    noticeQuestions: edition.questionCount,
    ownerId: null,
    structure: official,
  });

  return {
    examBlueprintId,
    skills: parsePlanGraph(own.graph).skills.flatMap(({ area, skillId, topics = [] }) => {
      const subject = area && findAreaSubject({ area, structure });
      return subject ? [{ skillId, subject: subject.name, topics }] : [];
    }),
    structure,
  };
}
