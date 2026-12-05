import { safeAsync } from "@zoonk/utils/error";
import { listExamParts } from "./exam-parts";
import {
  type BlueprintExtraction,
  type ExtractExamBlueprintParams,
} from "./extract-exam-blueprint";
import { applyQuestionFormats, extractQuestionFormats } from "./extract-question-formats";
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

/** Each subject's topics, by its index; null for a subject whose read failed. */
function readAllSubjectTopics({
  extraction,
  params,
}: {
  extraction: BlueprintExtraction;
  params: ExtractExamBlueprintParams;
}) {
  const { analytics, corrections = [], documents, exam, serviceTier, useFallback } = params;
  const subjects = listTopicSubjects(extraction);

  return Promise.all(
    subjects.map(async ({ name }, subject) => {
      const read = await safeAsync(() =>
        readSubjectTopics({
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
        }),
      );

      return read.data?.data ?? null;
    }),
  );
}

/**
 * The reads after the blueprint reading, tied to what it found: each subject's topics, the question
 * formats, which lead the reading's, then the subjects each written task is on and how its answers
 * are marked. Any of them failing leaves the reading as it is.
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
    safeAsync(() =>
      extractQuestionFormats({
        analytics,
        documents,
        exam,
        model: params.model,
        parts: listExamParts(extraction),
        serviceTier,
        useFallback,
      }),
    ),
  ]);

  const withFormats = applyQuestionFormats({
    extraction: applySubjectTopics({ extraction, found: topics }),
    found: formats.data?.data ?? [],
  });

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
