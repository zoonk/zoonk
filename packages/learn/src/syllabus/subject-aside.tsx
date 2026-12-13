"use client";

import { useExtracted, useFormatter } from "next-intl";
import { DetailAsideSection, DetailProperties, DetailProperty } from "../_components/detail-page";
import { useExamQuestionsLabel } from "../exam/use-exam-question-count";
import { type WrittenSubject } from "./subject-written-score";
import { WrittenStanding, getWrittenScale } from "./subject-written-standing";
import { type SyllabusSubject, type SyllabusView } from "./syllabus-types";

/** Whether Details has a row to show: a written part with no question count or skipped lesson has none. */
function hasSubjectDetails(subject: SyllabusSubject, written: WrittenSubject | null): boolean {
  return Boolean((!written && subject.questions) || subject.lessonsKnown > 0);
}

function SubjectDetails({
  questionsSource,
  showQuestions,
  subject,
}: {
  questionsSource: SyllabusView["questionsSource"];
  showQuestions: boolean;
  subject: SyllabusSubject;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const edition = questionsSource?.edition;
  const questionsLabel = useExamQuestionsLabel();

  return (
    <DetailProperties>
      {showQuestions && subject.questions ? (
        <DetailProperty
          label={
            edition
              ? t({
                  description:
                    "Labels a subject's count of questions from a past exam. The exam's name and year go last, after the separator, with no article before them.",
                  id: "questionsNamedExamEdition",
                  message: "Questions · {exam}",
                  values: { exam: edition },
                })
              : questionsLabel
          }
          mono
        >
          {format.number(subject.questions)}
        </DetailProperty>
      ) : null}

      {subject.lessonsKnown > 0 && (
        <DetailProperty
          label={t({
            description:
              "[lesson-count-label] Labels how many lessons the learner skipped by testing out.",
            id: "skippedLessonsLabel",
            message: "Skipped",
          })}
        >
          {t("{count, plural, one {# lesson} other {# lessons}}", { count: subject.lessonsKnown })}
        </DetailProperty>
      )}
    </DetailProperties>
  );
}

export function SubjectAside({
  questionsSource,
  subject,
  written,
}: {
  questionsSource: SyllabusView["questionsSource"];
  subject: SyllabusSubject;
  /** A written part shows where it stands in its place of its lessons' preparation. */
  written: WrittenSubject | null;
}) {
  const t = useExtracted();
  const levels = written && getWrittenScale(written) === "levels";

  return (
    <>
      {written && (
        <DetailAsideSection
          className="hidden min-[72rem]:flex"
          title={levels ? t("Grading") : t("Estimated score")}
          titleId="subject-written-standing-title"
        >
          <WrittenStanding titled={false} written={written} />
        </DetailAsideSection>
      )}

      {hasSubjectDetails(subject, written) && (
        <DetailAsideSection
          className="hidden min-[72rem]:flex"
          title={t("Details")}
          titleId="subject-details-title"
        >
          <SubjectDetails
            showQuestions={!written}
            questionsSource={questionsSource}
            subject={subject}
          />
        </DetailAsideSection>
      )}
    </>
  );
}
