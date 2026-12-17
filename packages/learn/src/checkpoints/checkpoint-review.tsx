"use client";

import { type CheckpointQuestion } from "@zoonk/core/checkpoints/checkpoint-contract";
import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { CheckIcon, ListChecksIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { AnswerOption, AnswerOptionGroup } from "../_components/answer-option";
import { AnswerPair } from "../_components/answer-pair";
import { DetailsDrawer } from "../_components/details-drawer";
import { FeedbackLine } from "../_components/feedback-line";
import { PageSectionTitle } from "../_components/page";
import { SheetHeader } from "../_components/sheet-header";
import { TaskHeaderMenu } from "../_components/task-header";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { STATEMENT_SIDES } from "../questions/_utils/statement-answer";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { ItemLine, ItemStem, ItemText } from "../questions/item-text";
import { useTrueFalseLabels } from "../questions/use-true-false-labels";
import { WorkedSteps, useAnswerLine } from "../session/question-block/question-feedback";
import { useCheckpointScreen } from "./checkpoint-context";
import { getReviewedOptions } from "./review-options";

type ReviewedAnswer = NonNullable<StudyBlockCompletionView["checkpoint"]>["answers"][number];

export function useReviewedAnswers(): ReviewedAnswer[] {
  const { checkpoint, duel } = useCheckpointScreen();
  return duel.state.completion?.checkpoint?.answers ?? checkpoint.result?.answers ?? [];
}

function ReviewAnswer({
  answer,
  question,
}: {
  answer: ReviewedAnswer;
  question: CheckpointQuestion;
}) {
  const { checkpoint } = useCheckpointScreen();
  const { answerLabel } = useTrueFalseLabels(checkpoint.trueFalseLabels);
  const answerLine = useAnswerLine(checkpoint.trueFalseLabels);

  const labels =
    question.format === "trueFalse"
      ? STATEMENT_SIDES.map((side) => answerLabel(side))
      : (question.options ?? []);

  const options = getReviewedOptions({
    correctAnswer: answer.correctAnswer,
    given: answer.givenAnswer ?? null,
    isCorrect: answer.isCorrect,
    optionCount: labels.length,
  });

  if (options && options.length > 0) {
    return (
      <AnswerOptionGroup>
        {options.map((option) => (
          <AnswerOption
            disabled
            key={option.index}
            marker={option.result === "right" ? <CheckIcon /> : <XIcon />}
            picked={option.picked}
            result={option.result}
          >
            <ItemLine text={labels[option.index] ?? ""} />
          </AnswerOption>
        ))}
      </AnswerOptionGroup>
    );
  }

  const rightAnswer = answerLine({
    answer: answer.correctAnswer,
    formattedAnswer: answer.formattedAnswer,
    question,
  });

  if (!rightAnswer) {
    return null;
  }

  const yours =
    !answer.isCorrect && answer.givenAnswer
      ? answerLine({ answer: answer.givenAnswer, question })
      : null;

  if (yours) {
    return <AnswerPair right={rightAnswer} yours={yours} />;
  }

  return (
    <p className="text-sm">
      <FeedbackLine kind="rightAnswer" labelClassName="text-muted-foreground">
        {rightAnswer}
      </FeedbackLine>
    </p>
  );
}

function ReviewItem({
  answer,
  question,
}: {
  answer: ReviewedAnswer;
  question: CheckpointQuestion;
}) {
  const t = useExtracted();

  return (
    <li className="border-border flex flex-col gap-3 border-b py-4 first:pt-0 last:border-b-0">
      <div className="flex items-start gap-3">
        <LineMarker className={answer.isCorrect ? "text-success-text" : "text-destructive-text"}>
          {answer.isCorrect ? (
            <CheckIcon
              aria-label={t({
                description: "[option-tag] Screen reader label for a correct answer.",
                message: "Correct",
              })}
              className="size-4"
              role="img"
            />
          ) : (
            <XIcon
              aria-label={t({
                description: "Marks the learner's answer as wrong.",
                message: "Not quite",
              })}
              className="size-4"
              role="img"
            />
          )}
        </LineMarker>

        <div className="min-w-0 flex-1 font-medium">
          <ItemStem locale={question.entry?.locale} text={question.question} />
        </div>

        <LineMarker>
          <ContentFeedbackMenu
            label={t("Question options")}
            screen="checkpoint-review"
            target={{ contentId: answer.itemId, contentKind: "item" }}
          />
        </LineMarker>
      </div>

      <div className="flex flex-col gap-3 pl-7">
        <ReviewAnswer answer={answer} question={question} />
        {answer.explanation && (
          <ItemText
            className="text-muted-foreground text-sm"
            locale={question.entry?.locale}
            text={answer.explanation}
          />
        )}
        {!answer.isCorrect && (
          <WorkedSteps locale={question.entry?.locale} steps={answer.workedSteps} />
        )}
      </div>
    </li>
  );
}

function ReviewRecordings() {
  const { checkpoint, duel } = useCheckpointScreen();

  const sets = [
    ...new Map(
      checkpoint.questions.flatMap((question) =>
        question.set?.listening && duel.state.verdicts[question.itemId] !== undefined
          ? [[question.set.id, question.set] as const]
          : [],
      ),
    ).values(),
  ];

  return sets.map((set) => (
    <ItemSetStimulus
      askedIn={checkpoint.blockId}
      key={set.id}
      place={false}
      set={set}
      transcript={duel.state.transcripts[set.id] ?? null}
    />
  ));
}

function ReviewList() {
  const { checkpoint } = useCheckpointScreen();
  const answers = useReviewedAnswers();

  return (
    <div className="flex flex-col gap-4">
      <ReviewRecordings />
      <ol className="flex flex-col">
        {answers.map((answer) => {
          const question = checkpoint.questions.find(
            (candidate) => candidate.itemId === answer.itemId,
          );

          return question ? (
            <ReviewItem answer={answer} key={answer.itemId} question={question} />
          ) : null;
        })}
      </ol>
    </div>
  );
}

export function CheckpointReviewSection() {
  const t = useExtracted();
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="flex w-full flex-col gap-3">
      <PageSectionTitle id={titleId}>{t("The answers")}</PageSectionTitle>
      <ReviewList />
    </section>
  );
}

function useReviewLabel(): string {
  const t = useExtracted();

  return t({
    description:
      "Button on a finished challenge: opens its questions with the right answers and why. Not a review session to start, and not a count of answers.",
    message: "See answers",
  });
}

export function CheckpointReviewDrawer() {
  const t = useExtracted();

  return (
    <DetailsDrawer label={useReviewLabel()} title={t("The answers")} trigger="secondary">
      <ReviewList />
    </DetailsDrawer>
  );
}

/** A finished duel's answers, in the menu at the header's end: its bar holds only the way on. */
export function CheckpointReviewMenu() {
  const t = useExtracted();
  const label = useReviewLabel();
  const [open, setOpen] = useState(false);

  if (useReviewedAnswers().length === 0) {
    return null;
  }

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <ListChecksIcon aria-hidden="true" />
          {label}
        </DropdownMenuItem>
      </TaskHeaderMenu>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{t("The answers")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-4">
            <ReviewList />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
