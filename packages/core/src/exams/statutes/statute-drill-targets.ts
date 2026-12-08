import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import "server-only";
import { type StatuteDrill } from "@zoonk/ai/tasks/items/statute-drills";
import { prisma } from "@zoonk/db";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { asksShortAnswers } from "../../library/exams/short-answers";
import {
  readLearnerExamStructure,
  toLearnerBlueprint,
} from "../../library/exams/words/learner-exam";
import { type KeyCheckedItem, checkItemKeys } from "../../library/items/check-item-keys";
import { createItems } from "../../library/items/create-items";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { namesMatch } from "../_utils/name-match";
import {
  type StatuteArticleText,
  formatStatuteSource,
  isStatuteSource,
  splitStatuteArticles,
  toStatuteShortName,
} from "./statute-articles";

const MAX_LAWS = 2;
const ARTICLES_PER_LAW = 8;
const FGV_PATTERN = /\bfgv\b/iu;

type StatuteDrillStyle = "cebraspe" | "fgv" | "generic";

export type StatuteDrillTarget = {
  articles: StatuteArticleText[];
  /** The exam's country, whose variety reasons and misconceptions are written in. */
  country: string | null;
  examBlueprintId: string;
  fillInTheBlank: boolean;
  language: string;
  law: { shortName: string; title: string; url: string | null };
  practitioner: boolean;
  skillId: string;
  sourceHash: string;
  sourceId: string;
  style: StatuteDrillStyle;
};

function getStyle({
  board,
  method,
}: {
  board: string | null;
  method: string | null;
}): StatuteDrillStyle {
  if (method === "wrongCancelsRight") {
    return "cebraspe";
  }

  return board && FGV_PATTERN.test(board) ? "fgv" : "generic";
}

/** Plans name a law "Lei 8.112/1990", leaving out the "nº" or "n." its title has. */
const NUMBER_SIGN = /\s+n(?:[º°o]|úmero)?\.?(?=\s*\d)/giu;

function findLawSkill({
  skills,
  title,
}: {
  skills: ReturnType<typeof parsePlanGraph>["skills"];
  title: string;
}): string | null {
  const shortName = toStatuteShortName(title).replaceAll(NUMBER_SIGN, "");

  const skill = skills.find(
    (candidate) =>
      namesMatch(candidate.name, shortName) ||
      (candidate.area !== null && namesMatch(candidate.area, shortName)),
  );

  return skill?.skillId ?? null;
}

/** Internal workflow bridge: the goal must come from the public boundary that created it. */
export async function loadStatuteDrillTargets(goalId: string): Promise<StatuteDrillTarget[]> {
  const goal = await prisma.goal.findUnique({
    include: { examBlueprint: true, plan: { select: { graph: true } } },
    where: { id: goalId },
  });

  const blueprint = goal?.examBlueprint;

  if (!goal || goal.kind !== "exam" || !blueprint || blueprint.ownerId) {
    return [];
  }

  const sources = await prisma.goalSource.findMany({
    select: { source: true },
    where: {
      goalId,
      source: { extractedText: { not: null }, kind: { not: "upload" }, visibility: "public" },
    },
  });

  const skills = parsePlanGraph(goal.plan?.graph).skills;

  const localized = await toLearnerBlueprint({
    blueprint,
    language: goal.language,
    wording: "store",
  });

  const structure = readLearnerExamStructure(localized);

  const style = getStyle({
    board: blueprint.board,
    method: structure?.mock?.scoring.method ?? null,
  });

  const fillInTheBlank = asksShortAnswers(structure);

  const targets = sources
    .map(({ source }) => source)
    .filter((source) => isStatuteSource({ title: source.title, url: source.url }))
    .flatMap((source) => {
      const skillId = findLawSkill({ skills, title: source.title });
      const articles = splitStatuteArticles(source.extractedText ?? "").slice(0, ARTICLES_PER_LAW);

      return skillId && articles.length > 0
        ? [
            {
              articles,
              country: blueprint.country,
              examBlueprintId: blueprint.id,
              fillInTheBlank,
              language: goal.language,
              law: {
                shortName: toStatuteShortName(source.title),
                title: source.title,
                url: source.url,
              },
              skillId,
              sourceHash: source.contentHash,
              sourceId: source.id,
              style,
            },
          ]
        : [];
    })
    .slice(0, MAX_LAWS);

  if (targets.length === 0) {
    return [];
  }

  const practitionerSkills = await prisma.skill.findMany({
    select: { id: true },
    where: { audience: "practitioner", id: { in: targets.map((target) => target.skillId) } },
  });

  return targets.map((target) => ({
    ...target,
    practitioner: practitionerSkills.some((skill) => skill.id === target.skillId),
  }));
}

/** Solves the drills against the articles they were written from; each keeps its reference. */
export async function checkStatuteDrillKeys({
  analytics,
  articles,
  drills,
  language,
  law,
  optionCount,
}: {
  analytics?: AiGenerationContext;
  articles: readonly StatuteArticleText[];
  drills: readonly StatuteDrill[];
  language: string;
  law: { shortName: string; title: string };
  optionCount: number;
}): Promise<KeyCheckedItem<StatuteDrill>[]> {
  const { kept } = await checkItemKeys({
    analytics,
    items: drills,
    language,
    optionCount,
    stimulus: formatStatuteSource({ articles, law }),
  });

  return kept.map(({ item }) => item);
}

export async function writeStatuteDrills({
  drills,
  optionCount,
  provenance,
  target,
}: {
  drills: readonly KeyCheckedItem<StatuteDrill>[];
  optionCount: number;
  provenance: LibraryProvenance;
  target: StatuteDrillTarget;
}): Promise<number> {
  const groups = [
    ...Map.groupBy(drills, (drill) => `${drill.format}\u0000${drill.reference}`).values(),
  ];

  const created = await Promise.all(
    groups.flatMap((group) => {
      const [first] = group;

      return first
        ? [
            createItems({
              examBlueprintId: target.examBlueprintId,
              format: first.format,
              items: group.map(({ reference: _reference, ...item }) => item),
              language: target.language,
              optionCount: first.format === "multipleChoice" ? optionCount : null,
              provenance: {
                ...provenance,
                runId: `${provenance.runId}:${first.format}:${first.reference}`,
              },
              skillId: target.skillId,
              source: { contentHash: target.sourceHash, sourceId: target.sourceId },
              sourceCitation: `${target.law.shortName}, ${first.reference}`,
            }).then((result) => result.created.length),
          ]
        : [];
    }),
  );

  return created.reduce((sum, count) => sum + count, 0);
}
