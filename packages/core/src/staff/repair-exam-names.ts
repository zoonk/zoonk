import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import { logInfo } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getExamBlueprintCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { formatExamName } from "../exams/exam-name";
import { lockPlanBlueprintWrite, writePlanInputs } from "../library/_utils/plan-input-write";
import {
  listExamWords,
  localizeExam,
  missingExamWords,
  needsExamWords,
  toExamWords,
} from "../library/exams/words/exam-words";
import { toExamText } from "../library/exams/words/learner-exam";
import { renameExamNames } from "../library/exams/words/rename-exam-names";
import {
  type ExamRenames,
  renameGraphNames,
  renameResultName,
  renameSettingNames,
} from "../library/exams/words/rename-stored-names";
import { parsePlanGraph, parsePlanSettings } from "../plans/planner/plan-state";
import { getStaffActor } from "./get-staff-actor";

type Selection = { after?: string; examBlueprintId?: string; goalId?: string };
type Target = { examBlueprintId: string; goalId: string; language: string };

const SCAN_SIZE = 100;
const NO_RENAMES: ExamRenames = new Map();

async function findTarget({ after, examBlueprintId, goalId }: Selection) {
  const goals = await prisma.goal.findMany({
    orderBy: { id: "asc" },
    select: { examBlueprint: { select: { id: true, language: true } }, id: true, language: true },
    take: SCAN_SIZE,
    where: {
      examBlueprintId: examBlueprintId ?? { not: null },
      id: goalId ?? (after ? { gt: after } : undefined),
    },
  });

  const goal = goals.find(
    ({ examBlueprint, language }) =>
      examBlueprint && needsExamWords({ blueprintLanguage: examBlueprint.language, language }),
  );

  const last = goals.at(-1);

  const next =
    !goalId && (goals.length === SCAN_SIZE || (goal && goal !== last))
      ? ((goal ?? last)?.id ?? null)
      : null;

  const language = goal && getContentLocale(goal.language);

  return {
    next,
    target:
      goal?.examBlueprint && language
        ? { examBlueprintId: goal.examBlueprint.id, goalId: goal.id, language }
        : null,
    unsupported: goal && !language ? { goalId: goal.id, language: goal.language } : null,
  };
}

async function readRepair(db: TransactionClient, target: Target) {
  const { examBlueprintId, goalId, language } = target;

  const goal = await db.goal.findFirst({
    include: {
      examBlueprint: true,
      examResult: { select: { examBlueprintId: true, examName: true } },
      plan: {
        select: {
          graph: true,
          items: {
            orderBy: { position: "asc" },
            select: { completedAt: true, id: true, skillId: true, status: true },
          },
          settings: true,
        },
      },
    },
    where: { examBlueprintId, id: goalId },
  });

  if (!goal?.examBlueprint || getContentLocale(goal.language) !== language) {
    return null;
  }

  const exam = toExamText(goal.examBlueprint);

  const row = await db.examBlueprintWords.findUnique({
    where: { blueprintLanguage: { examBlueprintId, language } },
  });

  const words = toExamWords(row?.words);

  const names = new Map(
    Object.entries(words).filter(([official, localized]) => official !== localized),
  );

  const officialName = formatExamName(exam);
  const localizedName = formatExamName(localizeExam(exam, words));

  if (officialName !== localizedName) {
    names.set(officialName, localizedName);
  }

  const graph = parsePlanGraph(goal.plan?.graph ?? {});

  const skillIds = [
    ...new Set(
      [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])].map(
        ({ skillId }) => skillId,
      ),
    ),
  ];

  const mastery =
    skillIds.length === 0
      ? []
      : await db.learnerSkill.findMany({
          orderBy: { skillId: "asc" },
          select: { lapses: true, recallDays: true, reps: true, skillId: true, state: true },
          where: { skillId: { in: skillIds }, userId: goal.userId },
        });

  return {
    examName:
      goal.examResult?.examBlueprintId === examBlueprintId ? goal.examResult.examName : null,
    graph: goal.plan?.graph,
    missingWords: missingExamWords({ list: listExamWords(exam), words }).length,
    names,
    progress: { mastery, planItems: goal.plan?.items ?? [] },
    row,
    settings: goal.plan?.settings,
    userId: goal.userId,
  };
}

type Repair = NonNullable<Awaited<ReturnType<typeof readRepair>>>;

function areaEntries(skills: ReturnType<typeof parsePlanGraph>["skills"] = []) {
  return skills.map(({ area, skillId, subject, topics }) => ({ area, skillId, subject, topics }));
}

function describeRepair(repair: Repair, names: ExamRenames) {
  const graph = parsePlanGraph(renameGraphNames(repair.graph ?? {}, names));
  const settings = parsePlanSettings(renameSettingNames(repair.settings ?? {}, names));
  const skills = [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])];

  return {
    areas: {
      extra: areaEntries(graph.extraSkills),
      focus: settings.focusAreas,
      focusParts: settings.focusParts,
      pastBasics: settings.pastBasicsAreas,
      reduced: settings.reducedAreas,
      setAside: areaEntries(graph.optionSkills),
      skipped: settings.skippedAreas,
      taken: areaEntries(graph.skills),
    },
    examName: repair.examName === null ? null : renameResultName(repair.examName, names),
    picks: { choices: settings.examChoices, subjects: settings.examSubjects },
    progress: repair.progress,
    skillIds: [...new Set(skills.map(({ skillId }) => skillId))],
  };
}

function report({
  after,
  before,
  status,
  target,
}: {
  after: ReturnType<typeof describeRepair>;
  before: Repair;
  status: "applied" | "needsWords" | "preview" | "unchanged";
  target: Target;
}) {
  return {
    ...target,
    after,
    before: describeRepair(before, NO_RENAMES),
    missingWords: before.missingWords,
    status,
  };
}

function previewRepair(target: Target, before: Repair) {
  const repaired = before.row?.repairedGoalIds.includes(target.goalId) ?? false;
  const status = repaired ? "unchanged" : "preview";

  return report({
    after: describeRepair(before, repaired ? NO_RENAMES : before.names),
    before,
    status: before.missingWords > 0 ? "needsWords" : status,
    target,
  });
}

async function applyRepair(target: Target) {
  const { examBlueprintId, goalId } = target;

  const applied = await writePlanInputs(async (tx) => {
    await lockPlanBlueprintWrite(tx, examBlueprintId);
    const before = await readRepair(tx, target);

    if (!before) {
      return null;
    }

    if (!before.row || before.missingWords > 0 || before.row.repairedGoalIds.includes(goalId)) {
      return { report: previewRepair(target, before), userId: before.userId };
    }

    await renameExamNames(tx, {
      ...target,
      names: before.names,
      shared: before.row.repairedGoalIds.length === 0,
    });

    await tx.examBlueprintWords.update({
      data: { repairedGoalIds: { push: goalId } },
      where: { id: before.row.id },
    });

    const after = await readRepair(tx, target);

    if (!after) {
      throw new Error("The goal's exam changed while renaming its stored wording.");
    }

    return {
      report: report({
        after: describeRepair(after, NO_RENAMES),
        before,
        status: "applied",
        target,
      }),
      userId: before.userId,
    };
  });

  if (applied?.report.status === "applied") {
    revalidateCacheTags([
      getExamBlueprintCacheTag(examBlueprintId),
      getGoalsCacheTag(applied.userId),
      getLearnerModelCacheTag(applied.userId),
    ]);
  }

  return applied?.report ?? null;
}

export async function repairExamNames(input: Selection & { apply: boolean }) {
  const actor = await getStaffActor(input.apply ? STAFF_REPAIR_SCOPE : undefined);

  if (actor.status !== "ready") {
    return { status: actor.status } as const;
  }

  const { next, target, unsupported } = await findTarget(input);
  const initial = target && (await readRepair(prisma, target));

  if (!target || !initial) {
    return {
      next,
      report: unsupported && { ...unsupported, status: "unsupportedLanguage" as const },
      status: "ready",
    } as const;
  }

  const preview = previewRepair(target, initial);
  const result = input.apply && preview.status === "preview" ? await applyRepair(target) : preview;

  logInfo(
    JSON.stringify({
      actorUserId: actor.userId,
      clientId: actor.clientId,
      event: "staff.exam-name-repair",
      ...target,
      status: result?.status ?? "changed",
    }),
  );

  return { next, report: result, status: "ready" } as const;
}
