"use client";

import { MAX_ESSAY_CHARACTERS } from "@zoonk/core/exams/essays/essay-limits";
import { type MockQuestion } from "@zoonk/core/exams/mocks/mock-view-contract";
import { InputGroup, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Textarea } from "@zoonk/ui/components/textarea";
import { MAX_FRACTION_DIGITS } from "@zoonk/utils/localized-number";
import { countWords } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { QuestionPages } from "../_components/question-pages";
import { QuestionLead } from "../_components/question-lead";
import { QuestionTitle } from "../_components/question-title";
import { ESSAY_FIELD_CLASS } from "../essay/essay-labels";
import { EssayWordCount } from "../essay/essay-word-count";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { NumericAnswerField } from "../questions/numeric-answer-field";
import { WritingLineCount } from "../writing/writing-editor";
import { WritingQuestionBody } from "../writing/writing-question";
import { useMockScreen } from "./mock-context";
import { MovesNote } from "./mock-moves";
import { MockOptions, MockStatement, useLocked } from "./mock-options";

const MAX_TYPED_ANSWER = 500;

function MockNumberAnswer({ question }: { question: MockQuestion }) {
  const { runner } = useMockScreen();
  const locked = useLocked();
  const answer = runner.drafts[question.itemId]?.answer ?? null;

  return (
    <NumericAnswerField
      entry={question.entry}
      grouping={false}
      locked={locked}
      maximumFractionDigits={MAX_FRACTION_DIGITS}
      onChange={(value) => runner.write(value === null ? null : { number: value })}
      onSubmit={(value) => runner.answer({ number: value })}
      result={null}
      unit={question.unit}
      value={answer && "number" in answer ? answer.number : null}
    />
  );
}

function MockWordAnswer({ question }: { question: MockQuestion }) {
  const t = useExtracted();
  const inputId = useId();
  const { runner } = useMockScreen();
  const locked = useLocked();
  const answer = runner.drafts[question.itemId]?.answer ?? null;

  return (
    <div className="flex flex-col gap-2">
      <label className="sr-only" htmlFor={inputId}>
        {t("Your answer")}
      </label>
      <InputGroup className="bg-background h-14 rounded-lg">
        <InputGroupInput
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          autoFocus
          className="text-lg md:text-lg"
          enterKeyHint="done"
          id={inputId}
          maxLength={MAX_TYPED_ANSWER}
          onChange={(event) => runner.write({ text: event.target.value })}
          readOnly={locked}
          spellCheck={false}
          value={answer && "text" in answer ? answer.text : ""}
        />
      </InputGroup>
    </div>
  );
}

/** The written answer's count sits in the runner's header, in view however long the answer grows. */
function getEssayCountId(itemId: string): string {
  return `mock-answer-count-${itemId}`;
}

/** The count of a written answer, for the runner's header to keep in view. */
export function MockEssayCount({ question }: { question: MockQuestion }) {
  const { runner } = useMockScreen();
  const answer = runner.drafts[question.itemId]?.answer ?? null;
  const text = answer && "text" in answer ? answer.text : "";
  const id = getEssayCountId(question.itemId);

  return question.writing ? (
    <WritingLineCount id={id} meter={false} text={text} writing={question.writing} />
  ) : (
    <EssayWordCount id={id} words={countWords(text)} />
  );
}

function EssayAnswer({ question }: { question: MockQuestion }) {
  const t = useExtracted();
  const textId = useId();
  const { runner } = useMockScreen();
  const answer = runner.drafts[question.itemId]?.answer ?? null;
  const text = answer && "text" in answer ? answer.text : "";

  return (
    <section className="flex flex-col gap-2">
      <label className="text-sm font-medium" htmlFor={textId}>
        {t("Your answer")}
      </label>
      <Textarea
        className={ESSAY_FIELD_CLASS}
        aria-describedby={getEssayCountId(question.itemId)}
        id={textId}
        maxLength={MAX_ESSAY_CHARACTERS}
        onChange={(event) => runner.write({ text: event.target.value })}
        readOnly={runner.pending}
        value={text}
      />
    </section>
  );
}

function MockAnswerInput({ question }: { question: MockQuestion }) {
  switch (question.format) {
    case "essay":
      return <EssayAnswer question={question} />;
    case "numeric":
      return <MockNumberAnswer question={question} />;
    case "typed":
      return <MockWordAnswer question={question} />;
    case "trueFalse":
      return <MockStatement question={question} />;
    case "multipleChoice":
      return <MockOptions question={question} />;
    default:
      return null;
  }
}

/** Keyed by its set, so it keeps playing while the learner answers along, as in the exam. */
export function MockRecording({ question }: { question: MockQuestion }) {
  const { runner } = useMockScreen();
  const { set } = question;

  if (!set?.listening) {
    return null;
  }

  const played = runner.view.current?.plays.find((plays) => plays.setId === set.id)?.played ?? 0;

  return (
    <ItemSetStimulus
      key={set.id}
      mock={{ limit: set.listening.plays, played, record: () => runner.play(set.id) }}
      set={set}
    />
  );
}

/** The learner's turn: the answer, then what the exam's rules allow from here. */
function MockTurn({ question }: { question: MockQuestion }) {
  return (
    <>
      <MockAnswerInput question={question} />
      <div className="text-muted-foreground mt-2 text-xs empty:hidden">
        <MovesNote />
      </div>
    </>
  );
}

export function MockQuestionCard({ question }: { question: MockQuestion }) {
  const { runner } = useMockScreen();
  const previous = runner.view.current?.questions[runner.position - 1];

  const media = question.set && !question.set.listening && (
    <ItemSetStimulus continued={previous?.set?.id === question.set.id} set={question.set} />
  );

  return (
    <div className="flex flex-col gap-4" data-slot="mock-question">
      {question.writing ? (
        <QuestionPages
          fillsPage
          support={
            <>
              {media}
              <QuestionTitle>{question.writing.title}</QuestionTitle>
              <WritingQuestionBody
                className="pb-4"
                question={{
                  context: question.context,
                  question: question.question,
                  writing: question.writing,
                }}
              />
            </>
          }
        >
          <MockTurn question={question} />
        </QuestionPages>
      ) : (
        <QuestionLead question={question} withTitle={question.format !== "trueFalse"} media={media}>
          <MockTurn question={question} />
        </QuestionLead>
      )}
    </div>
  );
}
