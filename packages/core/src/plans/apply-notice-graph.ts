import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, and, jsonAt, prisma, related } from "@zoonk/db";
import { loadSkillSurvivors } from "../learner/_utils/update-learner-skill";
import {
  loadNoticeSubjects,
  type prepareNoticeGraphRepair,
} from "../library/curriculum/exam-graph-repair";
import { findExamSkillGraph } from "../library/curriculum/exam-skill-graph";
import { prunePlanNoticeGraph } from "../library/curriculum/prune-plan-notice-graph";
import { addSharedNoticeSubjects } from "./_utils/add-shared-notice-subjects";
import { parsePlanChangePayload, toPlanChangePayload } from "./_utils/plan-change-payload";
import { loadPlanAtToken } from "./_utils/plan-token";
import { commitPath } from "./path/commit-path";
import { computePath } from "./path/compute-path";
import {
  followNoticeGraph,
  lastNoticeRound,
  placeFromSharedNotice,
} from "./path/follow-notice-graph";
import { joinOptionSkills } from "./path/option-skills";
import {
  type PlanGraph,
  type PlanGraphSkill,
  parsePlanGraph,
  parsePlanSettings,
} from "./path/plan-state";
import { NOTICE_SOURCE } from "./plan-change-contract";
import { PlanConflictError, withPlanRetry } from "./plan-conflict";

type NoticeRepair = NonNullable<Awaited<ReturnType<typeof prepareNoticeGraphRepair>>>;

async function loadPlanAdditions(planId: string): Promise<Set<string>> {
  const changes = await prisma.orm.public.PlanChange.where((row, tools) =>
    and(
      jsonAt(tools, row.payload, ["operations"]).contains([{ kind: "addSkills" }]),
      row.planId.eq(planId),
      row.status.eq("applied"),
    ),
  )
    .select("payload")
    .all();

  const ids = changes.flatMap((change) =>
    parsePlanChangePayload(change.payload).operations.flatMap((operation) =>
      operation.kind === "addSkills" ? operation.skills.map((skill) => skill.skillId) : [],
    ),
  );

  const survivorOf = await loadSkillSurvivors(ids);
  return new Set([...ids, ...ids.map((id) => survivorOf(id))]);
}

function describeDropped({
  current,
  dropped,
  graph,
}: {
  current: PlanGraph;
  dropped: ReadonlySet<string>;
  graph: PlanGraph;
}): string[] {
  const remaining = new Set(joinOptionSkills(graph).skills.map((skill) => skill.area));

  return [
    ...new Set(
      joinOptionSkills(current).skills.flatMap((skill) =>
        !skill.extra && dropped.has(skill.skillId)
          ? [skill.area && !remaining.has(skill.area) ? skill.area : skill.name]
          : [],
      ),
    ),
  ];
}

function addSharedExtras(graph: PlanGraph, shared: readonly PlanGraphSkill[]): PlanGraph {
  if (shared.length === 0) {
    return graph;
  }

  const existing = new Set(
    [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])].map(
      (skill) => skill.skillId,
    ),
  );

  const lastRound = lastNoticeRound(graph);

  const missing = shared
    .filter((skill) => !existing.has(skill.skillId))
    .map((skill) => ({ ...skill, round: Math.min(skill.round, lastRound) }));

  return missing.length === 0
    ? graph
    : { ...graph, extraSkills: [...(graph.extraSkills ?? []), ...missing] };
}

function withoutSkills(graph: PlanGraph, removed: ReadonlySet<string>): PlanGraph {
  const keep = (skill: { skillId: string }) => !removed.has(skill.skillId);
  const all = [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])];

  if (all.every((skill) => keep(skill))) {
    return graph;
  }

  return {
    ...graph,
    ...(graph.extraSkills && { extraSkills: graph.extraSkills.filter(keep) }),
    ...(graph.optionSkills && { optionSkills: graph.optionSkills.filter(keep) }),
    skills: graph.skills.filter(keep),
  };
}

async function verifyNoticeInputs({
  addsShared,
  blueprintId,
  language,
  notice,
  tx,
}: {
  addsShared: boolean;
  blueprintId: string;
  language: string;
  notice: NoticeRepair;
  tx: TransactionClient;
}) {
  const key = { examBlueprintId: blueprintId, language };

  const [subjects, stored] = await Promise.all([
    loadNoticeSubjects(key, tx),
    addsShared ? findExamSkillGraph(key, tx) : null,
  ]);

  const shared = addsShared && parsePlanGraph(stored?.graph);

  if (
    !subjects ||
    !isDeepStrictEqual(notice.subjects, subjects) ||
    (shared &&
      !isDeepStrictEqual(
        { extraSkills: notice.extraSkills, skills: notice.skills },
        { extraSkills: shared.extraSkills ?? [], skills: joinOptionSkills(shared).skills },
      ))
  ) {
    throw new PlanConflictError();
  }
}

type NoticeGraphInput = {
  blueprintId: string;
  droppedSkillIds?: readonly string[];
  goalId: string;
  graph?: PlanGraph;
  legacy?: boolean;
  notice?: NoticeRepair;
};

async function checkNoticeGraph({
  blueprintId,
  droppedSkillIds = [],
  goalId,
  graph,
  legacy,
  notice,
}: NoticeGraphInput) {
  const saved = await prisma.orm.public.Plan.where((row) =>
    and(
      row.goal.some((entry) =>
        and(
          entry.examBlueprintId.eq(blueprintId),
          entry.kind.eq("exam"),
          entry.status.eq("active"),
        ),
      ),
      row.goalId.eq(goalId),
    ),
  )
    .select("graph", "id", "inputVersion", "settings", "version")
    .include("goal", (goal) => goal.select("language"))
    .first();

  const current = parsePlanGraph(saved?.graph);

  if (!saved || current.skills.length === 0) {
    return null;
  }

  const { language } = related(saved.goal);

  const checkedNotice =
    notice ??
    (await loadNoticeSubjects({ examBlueprintId: blueprintId, language }).then(
      (subjects) => subjects && { extraSkills: [], skills: [], subjects },
    ));

  if (!checkedNotice) {
    return null;
  }

  const protectedIds =
    graph || droppedSkillIds.length > 0 ? await loadPlanAdditions(saved.id) : null;

  const legacyReading =
    graph && legacy
      ? followNoticeGraph({ askedExtras: parsePlanSettings(saved.settings).extras, current, graph })
      : graph;

  const beforePlacement = legacyReading ?? current;
  const placed = placeFromSharedNotice(beforePlacement, checkedNotice.skills);

  const checked = await prunePlanNoticeGraph({
    graph: placed,
    loadProtectedIds: async () => protectedIds ?? loadPlanAdditions(saved.id),
    subjects: checkedNotice.subjects,
  });

  const askedExtras = new Set(parsePlanSettings(saved.settings).extras);

  // A skill the learner added or asked for as an extra stays theirs, and one a later fix put back
  // in the shared graph stays too.
  const shared = new Set(
    [...checkedNotice.skills, ...checkedNotice.extraSkills].map((skill) => skill.skillId),
  );

  const removed = new Set(
    droppedSkillIds.filter(
      (id) => !protectedIds?.has(id) && !askedExtras.has(id) && !shared.has(id),
    ),
  );

  const dropped = new Set([...checked.dropped, ...removed]);

  const kept = withoutSkills(checked.graph, removed);

  const repaired = addSharedExtras(
    addSharedNoticeSubjects(kept, checkedNotice),
    checkedNotice.extraSkills,
  );

  // Only what the shared graph adds is checked against it, so a later fix can't undo a removal.
  const addsShared = placed !== beforePlacement || repaired !== kept;

  if (!graph && dropped.size === 0 && !addsShared) {
    return null;
  }

  return { addsShared, checkedNotice, current, dropped, language, repaired, saved };
}

async function settleNoticeGraph(input: NoticeGraphInput): Promise<boolean> {
  const { blueprintId, goalId, graph, legacy } = input;
  const repair = await checkNoticeGraph(input);

  if (!repair) {
    return false;
  }

  const { addsShared, checkedNotice, current, dropped, language, repaired, saved } = repair;
  const context = await loadPlanAtToken(goalId);

  if (
    !context ||
    context.goal.examBlueprintId !== blueprintId ||
    context.goal.kind !== "exam" ||
    context.goal.status !== "active"
  ) {
    return false;
  }

  if (
    saved.id !== context.plan.id ||
    saved.inputVersion !== context.plan.inputVersion ||
    saved.version !== context.plan.version
  ) {
    throw new PlanConflictError();
  }

  const nextGraph =
    graph && !legacy
      ? followNoticeGraph({
          askedExtras: context.state.settings.extras,
          current,
          droppedIds: dropped,
          graph: repaired,
        })
      : repaired;

  const state = { ...context.state, graph: nextGraph };

  const computed = await computePath({ context, state });

  if (computed.inputsKey === context.plan.inputsKey) {
    return false;
  }

  const noticeRemoved = describeDropped({ current, dropped, graph: computed.state.graph });

  await commitPath({
    change:
      noticeRemoved.length > 0
        ? {
            kind: "noticeChanged",
            payload: toPlanChangePayload({
              operations: [{ kind: "followNotice" }],
              pathEffect: {
                ...computed.effect,
                topics: [...new Set([...computed.effect.topics, ...noticeRemoved])],
              },
              source: NOTICE_SOURCE,
            }),
            reason: "",
            status: "applied",
          }
        : undefined,
    computed,
    context,
    extraWrites: (tx) =>
      verifyNoticeInputs({ addsShared, blueprintId, language, notice: checkedNotice, tx }),
  });

  return true;
}

export function applyNoticeGraph(input: NoticeGraphInput): Promise<boolean> {
  // Placement can make the plan stale between loading it and saving the notice.
  return input.notice ? settleNoticeGraph(input) : withPlanRetry(() => settleNoticeGraph(input));
}
