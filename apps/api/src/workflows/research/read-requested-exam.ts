import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { claimRunToken, waitForRun } from "../_shared/run-token";
import { readExamBlueprint } from "./read-exam-blueprint";
import { findSharedExamSources, getSharedExamToken } from "./shared-exam";
import {
  findExamBlueprintStep,
  findExamOfNoticeStep,
  findNamedExamStep,
} from "./steps/find-exam-blueprint-step";
import { planRequestedExamStep } from "./steps/plan-research-step";

/** What staff say about an exam nobody studies for yet. */
type RequestedExam = { country: string; language: string; name: string; noticeUrl: string | null };

function getContentCountry({ country }: RequestedExam): string | null {
  return country === ANY_COUNTRY ? null : country;
}

function findExam({ plan, request }: { plan: ExamResearchPlan; request: RequestedExam }) {
  return findExamBlueprintStep({
    contentCountry: getContentCountry(request),
    identity: {
      board: plan.board,
      country: plan.country,
      language: plan.language,
      name: plan.name,
      ownerId: null,
      role: plan.role,
    },
    linkedBlueprintId: null,
    searchTerms: plan.searchTerms,
  });
}

/** The exam's official notice, read now unless it's stored; null when none was found or readable. */
export async function readRequestedExam({
  analytics,
  request,
}: {
  analytics: ResearchAnalytics;
  request: RequestedExam;
}): Promise<string | null> {
  const named = request.noticeUrl ? null : await findNamedExamStep(request);

  if (named) {
    return named;
  }

  const plan = await planRequestedExamStep({
    analytics,
    country: request.country,
    language: request.language,
    name: request.name,
  });

  const lookup = await findExam({ plan, request });

  if (lookup.isCurrent && !request.noticeUrl) {
    return lookup.blueprintId;
  }

  using claim = await claimRunToken(getSharedExamToken(lookup));

  // A learner's research, or another request, is reading this exam: its reading is this one's too.
  const latest = claim.conflict
    ? await waitForRun(claim.conflict.runId).then(() => findExam({ plan, request }))
    : lookup;

  if (latest.isCurrent && !request.noticeUrl) {
    return latest.blueprintId;
  }

  const { board, notDownloaded, sourceIds } = await findSharedExamSources({
    analytics,
    identity: latest.identity,
    noticeUrl: request.noticeUrl,
    plan,
  });

  const [noticeId] = sourceIds;

  const sameNotice =
    noticeId && !latest.blueprintId
      ? await findExamOfNoticeStep({
          contentCountry: getContentCountry(request),
          request: latest.identity,
          sourceId: noticeId,
        })
      : null;

  if (sameNotice) {
    return sameNotice;
  }

  const saved = await readExamBlueprint({
    analytics,
    background: true,
    board,
    identity: latest.identity,
    isNew: !latest.blueprintId,
    notDownloaded,
    sourceIds,
  });

  // An exam's content rarely changes between editions, so the last one still says what to study.
  return saved?.examBlueprintId ?? latest.blueprintId;
}
