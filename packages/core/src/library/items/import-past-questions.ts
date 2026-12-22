import "server-only";
import { extractPastQuestions } from "@zoonk/ai/tasks/items/past-questions";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { EVERYONE } from "../private-to";
import { type PastPaperTarget, loadPastPaperText, savePastQuestions } from "./past-questions";

/** A first set per paper: enough real questions for weeks of practice. */
const QUESTIONS_PER_PAPER = 20;

/** The paper's text is read inside the step so it never goes into the run's history. */
export async function importPastQuestions({
  analytics,
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  target: PastPaperTarget;
  workflowRunId: string;
}): Promise<number> {
  const paperText = await loadPastPaperText(target.paper.id);

  if (!paperText) {
    return 0;
  }

  const { data, provenance } = await extractPastQuestions({
    analytics: toContentAnalytics({ analytics, scope: EVERYONE, workflowRunId }),
    count: QUESTIONS_PER_PAPER,
    country: target.country,
    exam: target.exam,
    format: target.format,
    language: target.language,
    optionCount: target.optionCount,
    paper: { text: paperText, title: target.paper.title },
    skills: target.skills.map(({ description, name }) => ({ description, name })),
  });

  const { created } = await savePastQuestions({
    paperText,
    provenance,
    questions: data.questions,
    target,
  });

  return created;
}
