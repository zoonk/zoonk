"use client";

import { type ExamView } from "@zoonk/core/exams/view/exam-view-contract";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import {
  PageSection,
  PageSectionHeader,
  PageSectionLabel,
  PageSectionTitle,
} from "../_components/page";
import { useFormatShare } from "../_utils/percent";
import { FrequencyChip, setsApart } from "../syllabus/frequency-chip";
import { groupSubjects } from "../syllabus/group-subjects";
import { QuestionsSourceNote } from "../syllabus/syllabus-notes";
import { useExamScreen } from "./exam-context";
import { useExamQuestionCount } from "./use-exam-question-count";
import { useSubjectScore } from "./use-subject-score";

type Subject = NonNullable<ExamView["map"]>["subjects"][number];
type Topic = Subject["topics"][number];

function showsPastExams(topics: readonly Topic[]): boolean {
  return setsApart(topics) || topics.some((topic) => topic.appearances !== null);
}

function TopicRow({ showFrequency, topic }: { showFrequency: boolean; topic: Topic }) {
  const t = useExtracted();

  return (
    <li className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <span className="min-w-0">{topic.name}</span>
      <LineMarker>
        {topic.appearances === null ? (
          showFrequency && <FrequencyChip frequency={topic.frequency} />
        ) : (
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {t("{count, plural, one {# time} other {# times}}", { count: topic.appearances })}
          </span>
        )}
      </LineMarker>
    </li>
  );
}

function useSubjectWeight() {
  const t = useExtracted();
  const questionCount = useExamQuestionCount();
  const formatShare = useFormatShare();

  return (subject: Subject): string => {
    if (subject.questions !== null) {
      return questionCount(subject.questions);
    }

    if (subject.share) {
      return t("{share} of the exam", { share: formatShare(subject.share) });
    }

    return "";
  };
}

function SubjectRequirement({ subject }: { subject: Subject }) {
  const score = useSubjectScore()(
    { qualifyingParts: subject.qualifyingParts, share: null },
    subject.group,
  );

  return score.length > 0 ? (
    <ListRowDescription>
      <FactSegments facts={score} />
    </ListRowDescription>
  ) : null;
}

function SubjectRow({
  hasFrequency,
  showFrequency,
  subject,
}: {
  hasFrequency: boolean;
  showFrequency: boolean;
  subject: Subject;
}) {
  const t = useExtracted();
  const weight = useSubjectWeight()(subject);
  const showTopicFrequency = setsApart(subject.topics);

  return (
    <li>
      <details className="group">
        <summary
          className={cn(
            LIST_ROW_INTERACTIVE_CLASS,
            "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
          )}
        >
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{subject.name}</ListRowTitle>
              <SubjectRequirement subject={subject} />
            </ListRowContent>
            <ListRowTrailing>
              {showFrequency && <FrequencyChip frequency={subject.frequency} />}
              {weight && <span className="font-mono text-xs">{weight}</span>}
            </ListRowTrailing>
          </ListRowBody>
          <FoldChevron />
        </summary>

        <div className="flex flex-col gap-1 px-4 pb-3">
          <ul className="flex flex-col">
            {subject.topics.map((topic) => (
              <TopicRow key={topic.name} showFrequency={showTopicFrequency} topic={topic} />
            ))}
          </ul>

          {hasFrequency && showsPastExams(subject.topics) && (
            <p className="text-muted-foreground text-xs">{t("From past exams")}</p>
          )}
        </div>
      </details>
    </li>
  );
}

const getGroupId = (index: number) => `exam-map-group-${index}`;

export function ExamMapSection() {
  const t = useExtracted();
  const { exam } = useExamScreen();
  const { map } = exam;

  if (!map || map.subjects.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby="exam-map-title">
      <PageSectionHeader>
        <PageSectionTitle id="exam-map-title">{t("What’s on the exam")}</PageSectionTitle>
      </PageSectionHeader>

      {groupSubjects(map.subjects, { modules: false }).map((group, index) => (
        <div className="flex flex-col gap-2" key={group.name ?? "all"}>
          {group.name && <PageSectionLabel id={getGroupId(index)}>{group.name}</PageSectionLabel>}

          <ListGroup as="ul" aria-labelledby={group.name ? getGroupId(index) : "exam-map-title"}>
            {group.subjects.map((subject) => (
              <SubjectRow
                hasFrequency={map.hasFrequency}
                key={subject.name}
                showFrequency={setsApart(map.subjects)}
                subject={subject}
              />
            ))}
          </ListGroup>
        </div>
      ))}

      <QuestionsSourceNote source={map.questionsSource} />
    </PageSection>
  );
}
