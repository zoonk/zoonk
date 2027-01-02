import {
  findTopicFrequencyLookup,
  recordTopicFrequency,
} from "@zoonk/core/library/exams/record-topic-frequency";
import {
  findBoardSubjectFrequency,
  findSubjectFrequency,
} from "@zoonk/core/library/exams/research-topic-frequency";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { acquireRunToken } from "../../_shared/run-token";
import { publishWithExamWords } from "../publish-exam-words";

async function readTopicLookupStep(examBlueprintId: string) {
  "use step";
  return findTopicFrequencyLookup({ examBlueprintId });
}

async function findSubjectFrequencyStep(input: Parameters<typeof findSubjectFrequency>[0]) {
  "use step";
  return findSubjectFrequency(input);
}

async function findBoardFrequencyStep(input: Parameters<typeof findBoardSubjectFrequency>[0]) {
  "use step";
  return findBoardSubjectFrequency(input);
}

async function saveTopicFrequencyStep(input: Parameters<typeof recordTopicFrequency>[0]) {
  "use step";
  return checkedExamPublication(() => recordTopicFrequency(input));
}

/**
 * One search per subject: a lookup of every subject at once rated the first ones and left the rest
 * out. What its board asks elsewhere is looked up at the same time, since a learner waits for the
 * exam, and kept only for a subject whose own papers nobody counted. One run at a time looks an exam
 * up, and only once it holds the turn does it read what's missing: the run before it may have saved it.
 */
export async function lookUpTopicFrequencyStep({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}): Promise<void> {
  using turn = await acquireRunToken(`topic-frequency:${examBlueprintId}`);
  const lookup = turn.conflict ? null : await readTopicLookupStep(examBlueprintId);

  if (!lookup) {
    return;
  }

  const today = toIsoDay(new Date());
  const { board, boardSubjects, exam, subjects } = lookup;

  // oxlint-disable-next-line zoonk/no-silent-catch -- The subjects found are saved, then the first failure is rethrown below.
  const results = await Promise.allSettled([
    ...subjects.map((subject) =>
      findSubjectFrequencyStep({ analytics, board, exam, subjects: [subject], today }),
    ),
    ...(board
      ? boardSubjects.map((subject) =>
          findBoardFrequencyStep({ analytics, board, exam, subjects: [subject], today }),
        )
      : []),
  ]);

  const failed = results.find((result) => result.status === "rejected");
  const found = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  const counted = new Set(found.flatMap(({ name, scope }) => (scope ? [] : [name])));

  await publishWithExamWords(
    (deferred) =>
      saveTopicFrequencyStep({
        complete: !failed,
        deferred,
        examBlueprintId,
        subjects: found.filter(({ name, scope }) => !scope || !counted.has(name)),
      }),
    analytics,
    "later",
  );

  if (failed) {
    throw failed.reason;
  }
}
