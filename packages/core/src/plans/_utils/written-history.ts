import { getWritingDecimals } from "../../exams/essays/_utils/writing-decimals";
import { type WrittenSample } from "../../learner/facts/written-samples";
import { toIsoDate } from "../path/plan-date";

function versionResult({ answer: { grade }, numericEligible, prompt }: WrittenSample) {
  if (grade.kind === "points" && (numericEligible || grade.zeroReason)) {
    return {
      decimals: getWritingDecimals(grade.max, [prompt.grading]),
      max: grade.max,
      range: grade.zeroReason ? { high: 0, low: 0 } : grade.total,
    };
  }

  return {
    criteria: {
      complete: grade.zeroReason
        ? 0
        : grade.criteria.filter(({ level }) => level === "complete").length,
      total: grade.criteria.length,
    },
    range: null,
  };
}

export function writtenHistory(samples: readonly WrittenSample[]) {
  const groups = new Map<string, Map<string, WrittenSample>>();
  const history = [];

  for (const sample of samples.toReversed()) {
    const { answer, itemId, mockExamId, studySessionId } = sample;
    const owner = JSON.stringify([mockExamId ?? studySessionId, itemId]);
    const { admissionId, version } = answer.conditions;

    if (version === "firstDraft") {
      const versions = new Map([[admissionId, sample]]);
      groups.set(owner, versions);
      history.push({ first: sample, versions });
    } else {
      groups.get(owner)?.set(admissionId, sample);
    }
  }

  return history.toReversed().map(({ first, versions }) => {
    const { taskKey, title, unit } = first.prompt;
    const latest = [...versions.values()].at(-1) ?? first;
    const [firstResult, latestResult] = [versionResult(first), versionResult(latest)];
    const comparable = (firstResult.range === null) === (latestResult.range === null);

    return {
      ...(comparable ? firstResult : latestResult),
      attemptId: latest.id,
      date: toIsoDate(first.localDate),
      ...(versions.size > 1 && comparable && { latestRewrite: latestResult }),
      taskKey,
      title,
      unit,
    };
  });
}
