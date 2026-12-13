import { getWritingDecimals } from "../../exams/essays/_utils/writing-decimals";
import { type WrittenSample } from "../../learner/facts/written-samples";
import { toIsoDate } from "../path/plan-date";

function versionResult({ answer: { grade }, numericEligible, prompt }: WrittenSample) {
  if (numericEligible && grade.kind === "points") {
    return {
      decimals: getWritingDecimals(grade.max, [prompt.grading]),
      max: grade.max,
      range: grade.total,
    };
  }

  if (grade.zeroReason) {
    return { range: { high: 0, low: 0 } };
  }

  return {
    criteria: {
      complete: grade.criteria.filter(({ level }) => level === "complete").length,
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
    const { lines, taskKey, title, unit } = first.prompt;
    const latest = [...versions.values()].at(-1);

    return {
      ...versionResult(first),
      attemptId: first.id,
      date: toIsoDate(first.localDate),
      estimatedLines: first.answer.conditions.estimatedLines,
      ...(latest && versions.size > 1 && { latestRewrite: versionResult(latest) }),
      lines,
      taskKey,
      title,
      unit,
      versions: versions.size,
    };
  });
}
