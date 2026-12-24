import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import "server-only";
import {
  STATUTE_DRILL_OPTION_COUNT,
  type StatuteDrill,
  generateStatuteDrills,
} from "@zoonk/ai/tasks/items/statute-drills";
import { and, prisma, related } from "@zoonk/db";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { asksShortAnswers } from "../../library/exams/short-answers";
import {
  readLearnerExamStructure,
  toLearnerBlueprint,
} from "../../library/exams/words/learner-exam";
import { type KeyCheckedItem, checkItemKeys } from "../../library/items/check-item-keys";
import { createItems } from "../../library/items/create-items";
import { type FlaggedDrillGroup } from "../../library/review-flags/flagged-content";
import { parsePlanGraph } from "../../plans/path/plan-state";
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
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .include("examBlueprint")
    .include("plan", (plan) => plan.select("graph"))
    .first();

  const blueprint = goal?.examBlueprint;

  if (!goal || goal.kind !== "exam" || !blueprint || blueprint.ownerId) {
    return [];
  }

  const sources = await prisma.orm.public.GoalSource.where({ goalId })
    .where((link) =>
      link.source.some((source) =>
        and(
          source.extractedText.isNotNull(),
          source.kind.neq("upload"),
          source.visibility.eq("public"),
        ),
      ),
    )
    .select("sourceId")
    .include("source")
    .all();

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
    .map(({ source }) => related(source))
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

  const practitionerSkills = await prisma.orm.public.Skill.where((row) =>
    and(row.audience.eq("practitioner"), row.id.in(targets.map((target) => target.skillId))),
  )
    .select("id")
    .all();

  return targets.map((target) => ({
    ...target,
    practitioner: practitionerSkills.some((skill) => skill.id === target.skillId),
  }));
}

type DrillRequest = {
  analytics: AiGenerationContext;
  target: StatuteDrillTarget | FlaggedDrillGroup;
};

const DRILLS_PER_LAW = 12;

function drillArticles(target: DrillRequest["target"]) {
  return "article" in target ? [target.article] : target.articles;
}

export async function draftStatuteDrills({ analytics, target }: DrillRequest) {
  const { data, provenance } = await generateStatuteDrills({
    analytics,
    articles: drillArticles(target),
    count: "itemIds" in target ? target.itemIds.length : DRILLS_PER_LAW,
    country: target.country,
    fillInTheBlank: "format" in target ? target.format === "typed" : target.fillInTheBlank,
    language: target.language,
    law: target.law,
    practitioner: target.practitioner,
    style: target.style,
  });

  return { drills: data.drills, provenance };
}

export async function checkStatuteDrillKeys({
  analytics,
  drills,
  target,
}: DrillRequest & { drills: readonly StatuteDrill[] }): Promise<KeyCheckedItem<StatuteDrill>[]> {
  const { kept } = await checkItemKeys({
    analytics,
    items: drills,
    language: target.language,
    optionCount: STATUTE_DRILL_OPTION_COUNT,
    stimulus: formatStatuteSource({ articles: drillArticles(target), law: target.law }),
  });

  return kept.map(({ item }) => item);
}

export async function writeStatuteDrills({
  drills,
  provenance,
  target,
}: {
  drills: readonly KeyCheckedItem<StatuteDrill>[];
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
              optionCount: first.format === "multipleChoice" ? STATUTE_DRILL_OPTION_COUNT : null,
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
