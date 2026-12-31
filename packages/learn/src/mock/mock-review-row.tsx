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
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleIcon, ContrastIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { ItemLine, ItemSupport, ItemText } from "../questions/item-text";
import { useTrueFalseLabels } from "../questions/use-true-false-labels";
import {
  UnsureMark,
  useMockQuestionLabel,
  useMockSectionTitle,
  useUnsureLabel,
} from "./mock-labels";

export type MockOutcome = MockReviewEntry["outcome"];

export const OUTCOME_MARKS = {
  blank: { className: "text-muted-foreground", icon: CircleIcon, part: "" },
  partial: {
    className: "text-muted-foreground",
    icon: ContrastIcon,
    part: "bg-muted-foreground/70",
  },
  right: { className: "text-success-text", icon: CheckIcon, part: "bg-success" },
  wrong: { className: "text-destructive-text", icon: XIcon, part: "bg-destructive" },
} as const;

export function useOutcomeWords(): Record<MockOutcome, string> {
  const t = useExtracted();

  return {
    blank: t({
      description:
        "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\".",
      id: "mockReviewBlank",
      message: "Blank",
    }),
    partial: t({
      description:
        "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\".",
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
  };
}

export function OutcomeIcon({ className, outcome }: { className?: string; outcome: MockOutcome }) {
  const { className: tone, icon: Icon } = OUTCOME_MARKS[outcome];
  return <Icon aria-hidden="true" className={cn(tone, className)} />;
}

/** The right answer as the learner gave it when it accepts several, otherwise the key. */
function getRightAnswer(entry: MockReviewEntry): string | null {
  return entry.outcome === "right"
    ? (entry.learnerAnswer ?? entry.correctAnswer)
    : entry.correctAnswer;
}

function useAnswerLine(labels: TrueFalseLabels) {
  const { answerText } = useTrueFalseLabels(labels);

  function answerLine(entry: MockReviewEntry, text: string | null): React.ReactNode {
    if (text === null) {
      return null;
    }

    if (entry.format === "typed") {
      return text;
    }

    return <ItemLine text={answerText({ answer: text, format: entry.format }) ?? text} />;
  }

  return answerLine;
}

/**
 * A right answer shows once, as the learner gave it: a typed question can accept more than one.
 * Any other shows theirs over the right one.
 */
function ReviewAnswers({ entry, labels }: { entry: MockReviewEntry; labels: TrueFalseLabels }) {
  const line = useAnswerLine(labels);
  const yours = entry.outcome === "right" ? null : entry.learnerAnswer;

  return <AnswerPair right={line(entry, getRightAnswer(entry))} yours={line(entry, yours)} />;
}

/** Where the question sits and what it tests: shown once it opens. */
function useEntryFacts(section: MockSectionView | undefined) {
  const title = useMockSectionTitle();
  const label = useMockQuestionLabel();

  return (entry: MockReviewEntry): (string | null)[] => [
    label({ number: entry.number, total: entry.total }),
    section ? title(section) : null,
    entry.area,
    entry.topic,
  ];
}

function ReviewEntryBody({ entry, labels }: { entry: MockReviewEntry; labels: TrueFalseLabels }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3 pt-1 pb-3">
      {entry.set && <ItemSetStimulus continued={false} set={entry.set} />}
      <ItemSupport
        className="text-muted-foreground"
        context={entry.context}
        image={entry.image}
        visual={entry.visual}
      />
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

/**
 * A true-or-false key is worded: on an exam that answers "right" or "wrong", a check beside "Wrong"
 * would read as two verdicts.
 */
function useKeyText(labels: TrueFalseLabels) {
  const t = useExtracted();
  const { answerText } = useTrueFalseLabels(labels);

  function keyText(entry: MockReviewEntry, key: string | null): string | null {
    const answer =
      entry.format === "trueFalse" ? answerText({ answer: key, format: entry.format }) : null;

    return answer
      ? t({
          description:
            'Under a true-or-false question in a mock exam\'s review: the answer the exam expected, like "Answer key: False".',
          message: "Answer key: {answer}",
          values: { answer },
        })
      : null;
  }

  return keyText;
}

/** Under the question: its number, then the right answer, until the row opens to both answers. */
function RightAnswerLine({ entry, labels }: { entry: MockReviewEntry; labels: TrueFalseLabels }) {
  const t = useExtracted();
  const line = useAnswerLine(labels);
  const keyText = useKeyText(labels);
  const key = getRightAnswer(entry);
  const worded = keyText(entry, key);
  const right = line(entry, key);

  return (
    <ListRowDescription className="flex min-w-0 items-center gap-1.5 in-aria-expanded:hidden">
      <span className="font-mono tabular-nums">{entry.number}</span>
      {worded && <span className="ms-1 min-w-0 truncate">{worded}</span>}
      {!worded && right !== null && (
        <span className="flex min-w-0 items-center gap-1">
          <CheckIcon aria-hidden="true" className="text-success-text ms-1 size-3 shrink-0" />
          <span className="sr-only">{t("Right answer")}</span>
          <span className="min-w-0 truncate">{right}</span>
        </span>
      )}
    </ListRowDescription>
  );
}

function ReviewEntry({
  entry,
  labels,
  section,
  showsUnsure,
}: {
  entry: MockReviewEntry;
  labels: TrueFalseLabels;
  section: MockSectionView | undefined;
  showsUnsure: boolean;
}) {
  const facts = useEntryFacts(section);
  const words = useOutcomeWords();
  const unsureLabel = useUnsureLabel();
  const said = [words[entry.outcome], entry.unsure ? unsureLabel : null].filter(Boolean);

  // The mark says how it went and the line under the question the right answer; which question it
  // is, its subject and topic show once it opens. A screen reader hears all of it with the question.
  return (
    <li data-slot="mock-review-entry">
      <Collapsible>
        <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
          <ListRowLeading>
            <ListRowIcon>
              <OutcomeIcon outcome={entry.outcome} />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle className="line-clamp-2 font-normal in-aria-expanded:line-clamp-none">
              <ItemLine text={entry.question} />
              <span className="sr-only">{`, ${said.join(", ")}`}</span>
            </ListRowTitle>
            <RightAnswerLine entry={entry} labels={labels} />
          </ListRowContent>
          {showsUnsure && entry.unsure && <UnsureMark className="text-warning-text" />}
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ListRowDescription className="pt-1">
            <FactSegments facts={facts(entry)} />
          </ListRowDescription>
          <ReviewEntryBody entry={entry} labels={labels} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** `showsUnsure` draws the bookmark on the rows the learner marked, outside the list of only those. */
export function ReviewRows({
  entries,
  labels,
  sectionOf,
  showsUnsure,
}: {
  entries: readonly MockReviewEntry[];
  labels: TrueFalseLabels;
  sectionOf: (entry: MockReviewEntry) => MockSectionView | undefined;
  showsUnsure: boolean;
}) {
  return (
    <ListGroup>
      <ol>
        {entries.map((entry) => (
          <ReviewEntry
            entry={entry}
            key={entry.itemId}
            labels={labels}
            section={sectionOf(entry)}
            showsUnsure={showsUnsure}
          />
        ))}
      </ol>
    </ListGroup>
  );
}
