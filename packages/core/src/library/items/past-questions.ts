import "server-only";
import { type PastQuestion, type PastQuestionFormat } from "@zoonk/ai/tasks/items/past-questions";
import { type Source, prisma, sql } from "@zoonk/db";
import { formatExamName } from "../../exams/exam-name";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { getExamChoiceFormat } from "../exams/exam-choice-format";
import { readLearnerExamContent, toLearnerBlueprint } from "../exams/words/learner-exam";
import { getKnownReusePolicy } from "../sources/reuse-policy";
import { reusePolicySchema } from "../sources/source-contract";
import { toStoredItem } from "./item-content";
import { checkPastQuestion } from "./past-question-checks";

const MAX_PAPER_SKILLS = 40;

const IMPORT_LOCK_NAMESPACE = 51_880;

export type PastPaperTarget = {
  /** The exam's country, whose variety the feedback around the quoted questions is written in. */
  country: string | null;
  exam: string;
  examBlueprintId: string;
  format: PastQuestionFormat;
  language: string;
  optionCount: number | null;
  paper: { id: string; title: string };
  skills: { description: string; id: string; name: string }[];
};

type PolicySource = Pick<Source, "publisher" | "reusePolicy" | "url">;

function readPolicies(source: PolicySource) {
  return [
    reusePolicySchema.safeParse(source.reusePolicy).data,
    getKnownReusePolicy({ publisher: source.publisher, url: source.url }),
  ].flatMap((policy) => (policy ? [policy.pastQuestions] : []));
}

function canQuotePastQuestions(source: PolicySource): boolean {
  const policies = readPolicies(source);
  return policies.includes("allowedWithCitation") && !policies.includes("notAllowed");
}

function forbidsQuoting(source: PolicySource | null): boolean {
  return source !== null && readPolicies(source).includes("notAllowed");
}

async function loadGoalSkills(graph: unknown): Promise<PastPaperTarget["skills"]> {
  const skillIds = parsePlanGraph(graph)
    .skills.map((skill) => skill.skillId)
    .slice(0, MAX_PAPER_SKILLS);

  const skills = await prisma.skill.findMany({
    select: { description: true, id: true, name: true },
    where: { id: { in: skillIds } },
  });

  return skillIds.flatMap((skillId) => skills.find((skill) => skill.id === skillId) ?? []);
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function listPastQuestionPapers({
  goalId,
}: {
  goalId: string;
}): Promise<PastPaperTarget[]> {
  const goal = await prisma.goal.findUnique({
    include: { examBlueprint: { include: { source: true } }, plan: { select: { graph: true } } },
    where: { id: goalId },
  });

  const official = goal?.examBlueprint;

  if (!goal || goal.kind !== "exam" || !official || official.ownerId) {
    return [];
  }

  const blueprint = await toLearnerBlueprint({
    blueprint: official,
    language: goal.language,
    wording: "store",
  });

  const content = readLearnerExamContent(blueprint);
  const format = getExamChoiceFormat(content.structure);

  const paperIds = [
    ...new Set(content.topicFrequency.map((topic) => topic.citation.sourceId)),
  ].filter((id) => id !== blueprint.sourceId);

  if (!format || paperIds.length === 0 || forbidsQuoting(blueprint.source)) {
    return [];
  }

  const [papers, skills] = await Promise.all([
    prisma.source.findMany({
      select: { id: true, publisher: true, reusePolicy: true, title: true, url: true },
      where: {
        extractedText: { not: null },
        id: { in: paperIds },
        items: { none: { examBlueprintId: blueprint.id } },
        language: goal.language,
        visibility: "public",
      },
    }),
    loadGoalSkills(goal.plan?.graph),
  ]);

  return papers
    .filter((paper) => canQuotePastQuestions(paper) && skills.length > 0)
    .map((paper) => ({
      country: blueprint.country,
      exam: formatExamName(blueprint),
      examBlueprintId: blueprint.id,
      format: format.kind,
      language: goal.language,
      optionCount: format.kind === "multipleChoice" ? format.options : null,
      paper: { id: paper.id, title: paper.title },
      skills,
    }));
}

export async function loadPastPaperText(paperId: string): Promise<string | null> {
  const paper = await prisma.source.findUnique({
    select: { extractedText: true },
    where: { id: paperId },
  });

  return paper?.extractedText ?? null;
}

type RejectedQuestion = { number: string; problems: string[] };

function checkQuestion({
  paperText,
  question: written,
  target,
}: {
  paperText: string;
  question: PastQuestion;
  target: PastPaperTarget;
}) {
  const { problems, question } = checkPastQuestion({
    paperText,
    question: written,
    target: { ...target, skillCount: target.skills.length },
  });

  return { problems, question, skillId: target.skills[question.skill - 1]?.id };
}

/** Internal workflow bridge; callers must authorize the paper import target. */
export async function savePastQuestions({
  paperText,
  provenance,
  questions,
  target,
}: {
  paperText: string;
  provenance: LibraryProvenance;
  questions: readonly PastQuestion[];
  target: PastPaperTarget;
}): Promise<{ created: number; rejected: RejectedQuestion[] }> {
  const checked = questions.map((question) => checkQuestion({ paperText, question, target }));

  const passing = checked.flatMap(({ problems, question, skillId }) =>
    problems.length === 0 && skillId ? [{ question, skillId }] : [],
  );

  const rejected = checked
    .filter((entry) => entry.problems.length > 0)
    .map(({ problems, question }) => ({ number: question.number, problems }));

  const created = await writePlanInputs(async (tx) => {
    const key = `${target.examBlueprintId}:${target.paper.id}`;

    await tx.$queryRaw(
      sql`SELECT pg_advisory_xact_lock(${IMPORT_LOCK_NAMESPACE}::int, hashtext(${key}))::text`,
    );

    const imported = await tx.item.count({
      where: { examBlueprintId: target.examBlueprintId, sourceId: target.paper.id },
    });

    if (imported > 0 || passing.length === 0) {
      return 0;
    }

    await lockPlanSourceWrite(tx, {
      blueprintIds: [target.examBlueprintId],
      skillIds: [...new Set(passing.map(({ skillId }) => skillId))],
    });

    const { count } = await tx.item.createMany({
      data: passing.map(({ question, skillId }) => ({
        ...toStoredItem(question.item, { quoted: true }),
        examBlueprintId: target.examBlueprintId,
        language: target.language,
        skillId,
        sourceCitation: question.citation.trim(),
        sourceId: target.paper.id,
        ...toProvenanceData(provenance),
      })),
    });

    return count;
  });

  return { created, rejected };
}
