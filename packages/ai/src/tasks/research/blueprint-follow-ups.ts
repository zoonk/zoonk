import { safeAsync } from "@zoonk/utils/error";
import { listExamParts } from "./exam-parts";
import {
  type BlueprintExtraction,
  type ExtractExamBlueprintParams,
} from "./extract-exam-blueprint";
import { extractQuestionFormats } from "./extract-question-formats";
import {
  applyWrittenTaskSubjects,
  findWrittenTaskSubjects,
  listTaskSubjectInputs,
} from "./find-written-task-subjects";
import { readSubjectTopics } from "./read-subject-topics";
import {
  applyWrittenGrading,
  listWrittenGradingInputs,
  readWrittenGrading,
} from "./read-written-grading";
import { preferDocumentText } from "./research-documents";
import { applySubjectTopics, isTopicsCorrection, listTopicSubjects } from "./subject-topics";

/**
 * Each subject's topics, by its index; one that fails fails the reading, as the API's step does. The
 * first is read alone so the rest read the documents from its cache, as `readBlueprintSections` does.
 */
async function readAllSubjectTopics({
  extraction,
  params,
}: {
  extraction: BlueprintExtraction;
  params: ExtractExamBlueprintParams;
}) {
  const { analytics, corrections = [], documents, exam, serviceTier, useFallback } = params;
  const subjects = listTopicSubjects(extraction);

  const [first, ...rest] = subjects.map(({ name }, subject) => async () => {
    const read = await readSubjectTopics({
      analytics,
      documents: preferDocumentText(documents),
      earlierUnconfirmed: corrections.some(
        (correction) => isTopicsCorrection(correction) && correction.subject === name,
      ),
      exam,
      serviceTier,
      subject,
      subjects,
      useFallback,
    });

    return read.data;
  });

  if (!first) {
    return [];
  }

  const firstTopics = await first();
  return [firstTopics, ...(await Promise.all(rest.map((read) => read())))];
}

/**
 * The reads after the blueprint reading, tied to what it found: each subject's topics, the question
 * formats, then the subjects each written task is on and how its answers are marked. A topics or
 * formats read failing fails the reading, as the workflow's step does; any other leaves it as it is.
 */
export async function readFollowUps({
  extraction,
  params,
}: {
  extraction: BlueprintExtraction;
  params: ExtractExamBlueprintParams;
}): Promise<BlueprintExtraction> {
  const { analytics, documents, exam, serviceTier, useFallback } = params;

  const [topics, formats] = await Promise.all([
    readAllSubjectTopics({ extraction, params }),
    extractQuestionFormats({
      analytics,
      documents,
      exam,
      model: params.model,
      parts: listExamParts(extraction),
      serviceTier,
      useFallback,
    }),
  ]);

  const withFormats = {
    ...applySubjectTopics({ extraction, found: topics }),
    formats: formats.data,
  };

  const [subjects, grading] = await Promise.all([
    safeAsync(() =>
      findWrittenTaskSubjects({
        ...listTaskSubjectInputs(withFormats),
        analytics,
        documents,
        exam,
        serviceTier,
        useFallback,
      }),
    ),
    safeAsync(() =>
      readWrittenGrading({
        analytics,
        documents,
        exam,
        serviceTier,
        tasks: listWrittenGradingInputs(withFormats),
        useFallback,
      }),
    ),
  ]);

  return applyWrittenGrading({
    extraction: applyWrittenTaskSubjects({
      extraction: withFormats,
      found: subjects.data?.data ?? [],
    }),
    found: grading.data?.data ?? [],
  });
}
