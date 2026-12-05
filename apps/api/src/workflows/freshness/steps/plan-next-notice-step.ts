import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type ExamResearchPlan,
  generateExamResearchPlan,
} from "@zoonk/ai/tasks/research/research-plan";
import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type ResearchAnalytics } from "../../research/_utils/research-analytics";

export async function planNextNoticeStep({
  analytics,
  identity,
}: {
  analytics: ResearchAnalytics;
  identity: ExamIdentity;
}): Promise<ExamResearchPlan> {
  "use step";

  const { data } = await generateExamResearchPlan({
    analytics,
    details: JSON.stringify({ board: identity.board, country: identity.country, edition: "next" }),
    goal: formatExamName(identity),
    serviceTier: chooseServiceTier({ wait: "later" }),
  });

  return data;
}
