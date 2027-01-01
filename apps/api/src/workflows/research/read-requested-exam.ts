import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { claimRunToken, waitForRun } from "../_shared/run-token";
import { readExamBlueprint } from "./read-exam-blueprint";
import { findSharedExamSources, getSharedExamToken } from "./shared-exam";
import {
  type ExamLookup,
  findExamOfNoticeStep,
  findExamStep,
  findKeptExamIdStep,
} from "./steps/find-exam-step";
import { planRequestedExamStep } from "./steps/plan-research-step";

/** What staff say about an exam nobody studies for yet. */
type RequestedExam = { country: string; language: string; name: string; noticeUrl: string | null };

function findExam({ plan, request }: { plan: ExamResearchPlan; request: RequestedExam }) {
  return findExamStep({
    contentCountry: request.country === ANY_COUNTRY ? null : request.country,
    ownerId: null,
    plan,
  });
}

type RequestedReading = { examBlueprintId: string; examId: string };

function toRequestedReading({ blueprintId, identity }: ExamLookup): RequestedReading | null {
  return blueprintId ? { examBlueprintId: blueprintId, examId: identity.examId } : null;
}

/** The exam's official notice, read now unless it's stored; null when none was found or readable. */
export async function readRequestedExam({
  analytics,
  request,
}: {
  analytics: ResearchAnalytics;
  request: RequestedExam;
}): Promise<RequestedReading | null> {
  const plan = await planRequestedExamStep({
    analytics,
    country: request.country,
    language: request.language,
    name: request.name,
  });

  const lookup = await findExam({ plan, request });

  if (lookup.isCurrent && !request.noticeUrl) {
    return toRequestedReading(lookup);
  }

  using claim = await claimRunToken(getSharedExamToken(lookup.identity));

  // A learner's research, or another request, is reading this exam: its reading is this one's too.
  const latest = claim.conflict
    ? await waitForRun(claim.conflict.runId).then(() => findExam({ plan, request }))
    : lookup;

  if (latest.isCurrent && !request.noticeUrl) {
    return toRequestedReading(latest);
  }

  const { board, notDownloaded, sourceIds } = await findSharedExamSources({
    analytics,
    identity: latest.identity,
    noticeUrl: request.noticeUrl,
    plan,
  });

  const noticed = await findExamOfNoticeStep({ lookup: latest, sourceId: sourceIds[0] });
  const { blueprintId, identity } = noticed;

  const read = await readExamBlueprint({
    analytics,
    background: true,
    board,
    identity,
    isNew: !blueprintId,
    notDownloaded,
    sourceIds,
  });

  // An exam's content rarely changes between editions, so the last one still says what to study.
  const examBlueprintId = read?.examBlueprintId ?? blueprintId;

  return examBlueprintId
    ? { examBlueprintId, examId: await findKeptExamIdStep(identity.examId) }
    : null;
}
