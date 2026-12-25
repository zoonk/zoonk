import {
  findTopicFrequencyLookup,
  recordTopicFrequency,
} from "@zoonk/core/library/exams/record-topic-frequency";
import { findSubjectFrequency } from "@zoonk/core/library/exams/research-topic-frequency";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { publishWithExamWords } from "../publish-exam-words";

async function readTopicLookupStep(examBlueprintId: string) {
  "use step";
  return findTopicFrequencyLookup({ examBlueprintId });
}

async function findSubjectFrequencyStep(input: Parameters<typeof findSubjectFrequency>[0]) {
  "use step";
  return findSubjectFrequency(input);
}

async function saveTopicFrequencyStep(input: Parameters<typeof recordTopicFrequency>[0]) {
  "use step";
  return checkedExamPublication(() => recordTopicFrequency(input));
}
/** One search per subject: a lookup of every subject at once rated the first ones and left the rest out. */
export async function lookUpTopicFrequencyStep({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}): Promise<void> {
  const lookup = await readTopicLookupStep(examBlueprintId);

  if (!lookup) {
    return;
  }

  const today = toIsoDay(new Date());

  // oxlint-disable-next-line zoonk/no-silent-catch -- The subjects found are saved, then the first failure is rethrown below.
  const results = await Promise.allSettled(
    lookup.subjects.map((subject) =>
      findSubjectFrequencyStep({ ...lookup, analytics, subjects: [subject], today }),
    ),
  );

  const failed = results.find((result) => result.status === "rejected");

  await publishWithExamWords(
    (deferred) =>
      saveTopicFrequencyStep({
        complete: !failed,
        deferred,
        examBlueprintId,
        subjects: results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
      }),
    analytics,
    "later",
  );

  if (failed) {
    throw failed.reason;
  }
}
