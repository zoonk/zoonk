"use client";

import {
  type MockReviewEntry,
  type MockSectionView,
} from "@zoonk/core/exams/mocks/mock-view-contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleIcon, ContrastIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { AnswerPair } from "../_components/answer-pair";
import { ItemCitationNote } from "../_components/item-citation";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ROW_FOLD_CLASS,
} from "../_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { FactSegments } from "../_components/task-meta";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { ItemLine, ItemText } from "../questions/item-text";
import { useTrueFalseLabels } from "../questions/use-true-false-labels";
import { UnsureFact, useMockQuestionLabel, useMockSectionTitle } from "./mock-labels";

/**
 * A right answer shows once, as the learner gave it: a typed question can accept more than one.
 * Any other shows theirs over the right one.
 */
function ReviewAnswers({ entry, labels }: { entry: MockReviewEntry; labels: TrueFalseLabels }) {
  const { answerText } = useTrueFalseLabels(labels);
  const isRight = entry.outcome === "right";
  const yours = isRight ? null : entry.learnerAnswer;
  const right = isRight ? (entry.learnerAnswer ?? entry.correctAnswer) : entry.correctAnswer;

  const line = (text: string) =>
    entry.format === "typed" ? (
      text
    ) : (
      <ItemLine text={answerText({ answer: text, format: entry.format }) ?? text} />
    );

  return (
    <AnswerPair
      right={right === null ? null : line(right)}
      yours={yours === null ? null : line(yours)}
    />
  );
}

/** The row says which question it is and how it went, in a word for every outcome: the list holds right answers marked "Not sure" too. */
function useEntryFacts(section: MockSectionView | undefined) {
  const t = useExtracted();
  const title = useMockSectionTitle();
  const label = useMockQuestionLabel();

  return (entry: MockReviewEntry): (string | null)[] => [
    label({ number: entry.number, total: entry.total }),
    section ? title(section) : entry.area,
    {
      blank: t({
        description:
          "How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\".",
        id: "mockReviewBlank",
        message: "Blank",
      }),
      partial: t({
        description:
          "How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\".",
        id: "mockReviewPartlyRight",
        message: "Partly right",
      }),
      right: t({
        description:
          "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\".",
        id: "mockReviewRight",
        message: "Right",
      }),
      wrong: t({
        description:
          "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\".",
        id: "mockReviewWrong",
        message: "Wrong",
      }),
    }[entry.outcome],
  ];
}

const OUTCOME_MARKS = {
  blank: { className: "text-muted-foreground", icon: CircleIcon },
  partial: { className: "text-muted-foreground", icon: ContrastIcon },
  right: { className: "text-success-text", icon: CheckIcon },
  wrong: { className: "text-destructive-text", icon: XIcon },
} as const;

function OutcomeMark({ outcome }: { outcome: MockReviewEntry["outcome"] }) {
  const { className, icon: Icon } = OUTCOME_MARKS[outcome];

  return (
    <ListRowLeading>
      <ListRowIcon className={className}>
        <Icon />
      </ListRowIcon>
    </ListRowLeading>
  );
}

function ReviewEntryBody({
  children,
  entry,
  labels,
}: {
  children: React.ReactNode;
  entry: MockReviewEntry;
  labels: TrueFalseLabels;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3 pt-1 pb-3">
      {children}
      {entry.set && <ItemSetStimulus continued={false} set={entry.set} />}
      {entry.context && (
        <ItemText className="text-muted-foreground text-reading" text={entry.context} />
      )}
      <ReviewAnswers entry={entry} labels={labels} />
      {entry.explanation && <ItemText className="text-reading" text={entry.explanation} />}

      <div className="-my-1 flex items-center justify-between gap-3 [&>.edge]:me-[max(-16px,calc(-1*var(--edge-pull)))]">
        {entry.citation ? (
          <ItemCitationNote
            citation={entry.citation}
            className="text-muted-foreground min-w-0 flex-1 wrap-anywhere"
          />
        ) : (
          <span />
        )}
        <ContentFeedbackMenu
          label={t("Question options")}
          screen="mock-review"
          target={{ contentId: entry.itemId, contentKind: "item" }}
        />
      </div>
    </div>
  );
}

function ReviewEntry({
  entry,
  labels,
  section,
}: {
  entry: MockReviewEntry;
  labels: TrueFalseLabels;
  section: MockSectionView | undefined;
}) {
  const facts = useEntryFacts(section);
  const unsure = entry.unsure ? <UnsureFact /> : null;

  // The mark says how it went at a glance; which question it is shows once it opens, and a screen
  // reader hears it with the question.
  return (
    <li data-slot="mock-review-entry">
      <Collapsible>
        <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
          <OutcomeMark outcome={entry.outcome} />
          <ListRowContent>
            <ListRowTitle className="line-clamp-2 font-normal text-wrap in-aria-expanded:line-clamp-none">
              <ItemLine text={entry.question} />
            </ListRowTitle>
            <span className="sr-only">
              <FactSegments extra={unsure} facts={facts(entry)} />
            </span>
          </ListRowContent>
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ReviewEntryBody entry={entry} labels={labels}>
            <ListRowDescription aria-hidden="true">
              <FactSegments extra={unsure} facts={facts(entry)} />
            </ListRowDescription>
          </ReviewEntryBody>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * Every question the learner missed or wasn't sure of, as rows of one list: what each asked, and
 * which it was. A row opens in place to its passage, the answers and why.
 */
export function MockReview({
  review,
  sections,
  trueFalseLabels,
}: {
  review: readonly MockReviewEntry[];
  sections: readonly MockSectionView[];
  trueFalseLabels: TrueFalseLabels;
}) {
  const t = useExtracted();
  const titleId = useId();

  if (review.length === 0) {
    return null;
  }

  const severalQuestionSections = sections.filter((section) => section.questions > 0).length > 1;

  return (
    <PageSection aria-labelledby={titleId} className="w-full gap-1" data-slot="mock-review">
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{t("To review")}</PageSectionTitle>
        <PageSectionDetail>{String(review.length)}</PageSectionDetail>
      </PageSectionHeader>

      <ListGroup>
        <ol>
          {review.map((entry) => (
            <ReviewEntry
              entry={entry}
              key={entry.itemId}
              labels={trueFalseLabels}
              section={severalQuestionSections ? sections[entry.section] : undefined}
            />
          ))}
        </ol>
      </ListGroup>
    </PageSection>
  );
}
