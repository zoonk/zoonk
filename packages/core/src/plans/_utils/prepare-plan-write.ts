import "server-only";
import { prisma } from "@zoonk/db";
import { PHASE_DATES_SOURCE } from "../plan-change-contract";
import { getFullCourseFinishDate } from "../planner/after-exam";
import { fromIsoDate } from "../planner/plan-calendar";
import { findAudienceOperation } from "./audience-change";
import { toComputedPlanWrite } from "./computed-plan-write";
import { computeCheckedChange, loadExtraOffer } from "./extra-offer";
import { loadFitOffer } from "./fit-offer";
import { applyChangeOperations } from "./part-areas";
import { parsePlanChangePayload, toPlanChangePayload } from "./plan-change-payload";
import { type PlanContext } from "./plan-context";
import { readShownFeasibility, toFeasibilityView } from "./plan-feasibility-view";
import { getPlanPreviewBasis } from "./plan-preview-basis";
import { readPlanSummary, toPlanSummary } from "./plan-summary";
import { type ProposalReplacement, getReplacedProposalIds } from "./replace-waiting-proposals";
import { type ComputedPlan } from "./replan";
import { retainPlanAllocation } from "./retained-plan-allocation";
import { maySuggestPlanTime } from "./suggested-time";
import { type PlanWrite } from "./write-plan";

function getComputedPlanContext({
  computed,
  context,
}: {
  computed: ComputedPlan;
  context: PlanContext;
}): PlanContext {
  return {
    ...context,
    goal: {
      ...context.goal,
      dailyMinutes: computed.state.goal.dailyMinutes,
      targetDate: computed.state.goal.targetDate
        ? fromIsoDate(computed.state.goal.targetDate)
        : null,
    },
    items: computed.built.items.map((item, position) => ({
      ...item,
      facts: { ...computed.itemFacts.get(item.key), schemaVersion: 1 },
      id: item.id ?? item.key,
      position,
    })),
    phases: computed.built.phases,
    plan: { ...context.plan, version: context.plan.version + 1 },
    state: computed.state,
  };
}

async function prepareReadModel({
  computed,
  context,
  replacement,
}: {
  computed: ComputedPlan;
  context: PlanContext;
  replacement?: ProposalReplacement;
}) {
  const saved = getComputedPlanContext({ computed, context });

  const feasibility = readShownFeasibility({
    coverage: computed.selected.coverage,
    feasibility: computed.feasibility,
  });

  const [fitOffer, previews] = await Promise.all([
    loadFitOffer({ baseline: computed, context: saved, feasibility }),
    prepareProposalPreviews({ baseline: computed, context: saved, replacement }),
  ]);

  const { dailyMinutes, targetDate } = saved.goal;

  const suggestionPending = maySuggestPlanTime({
    dailyMinutes,
    pastDate: targetDate !== null && targetDate < saved.today,
    shown: feasibility,
  });

  const extraOffer = fitOffer ? null : await loadExtraOffer({ baseline: computed, context: saved });

  return {
    previews,
    summary: toPlanSummary({
      advice: {
        extraOffer,
        feasibility: toFeasibilityView(feasibility),
        fitOffer,
        fullCourseEndDate: getFullCourseFinishDate(computed),
        suggested: null,
        ...(suggestionPending && { suggestionPending }),
      },
      context,
      selected: computed.selected,
    }),
  };
}

async function prepareProposalPreviews({
  baseline,
  context,
  replacement,
}: {
  baseline: ComputedPlan;
  context: PlanContext;
  replacement?: ProposalReplacement;
}) {
  const proposals = await prisma.planChange.findMany({
    where: { planId: context.plan.id, status: "proposed" },
  });

  const replaced = new Set(
    replacement ? getReplacedProposalIds({ replacement, waiting: proposals }) : [],
  );

  const previews = await Promise.all(
    proposals.map(async (proposal) => {
      const payload = parsePlanChangePayload(proposal.payload);

      if (
        replaced.has(proposal.id) ||
        proposal.id === replacement?.except ||
        payload.source === PHASE_DATES_SOURCE ||
        findAudienceOperation(payload.operations)
      ) {
        return null;
      }

      const result = await applyChangeOperations({ context, operations: payload.operations });

      const change =
        "error" in result
          ? null
          : await computeCheckedChange({
              baseline,
              context,
              operations: result.operations,
              state: result.state,
            });

      const priced = change && !("error" in change) && !change.unchanged ? change : null;
      const { deepen: _previousCard, ...rest } = payload;

      return {
        id: proposal.id,
        payload: toPlanChangePayload({
          ...rest,
          ...(priced?.deepen && { deepen: priced.deepen }),
          effect: priced?.effect ?? null,
          operations: priced?.operation ? [priced.operation] : payload.operations,
          previewBasis: getPlanPreviewBasis(context),
        }),
      };
    }),
  );

  return previews.filter((preview) => preview !== null);
}

export async function preparePlanWrite(input: {
  computed: ComputedPlan;
  context: PlanContext;
  replacement?: ProposalReplacement;
}): Promise<PlanWrite> {
  return { ...toComputedPlanWrite(input), ...(await prepareReadModel(input)) };
}

export async function prepareRetainedPlanWrite({
  computed,
  context,
}: {
  computed: ComputedPlan;
  context: PlanContext;
}) {
  const built = retainPlanAllocation({ built: computed.built, context });
  const selected = computed.summarizeRetained();

  const saved = readPlanSummary({
    plan: { ...context.plan, userId: context.goal.userId },
    value: context.plan.summary,
  });

  const readModel =
    built && selected
      ? await prepareReadModel({
          computed: { ...computed, built, selected },
          context: { ...context, plan: { ...context.plan, version: context.plan.version - 1 } },
        })
      : { previews: [], summary: saved };

  return { ...readModel, graph: computed.state.graph, inputsKey: computed.inputsKey };
}
