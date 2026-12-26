"use client";

import { changeTestAction, swapQuestionAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { RefreshCwIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { TestChoices } from "./test-choices";
import { useTestReasons } from "./use-test-reasons";

type Question = TestPage["questions"][number];

/** Another of the same skill and level, or none of it. Each is its own press, so neither waits for the other. */
function QuestionButtons({ assignmentId, question }: { assignmentId: string; question: Question }) {
  const t = useExtracted();
  const why = useTestReasons();
  const { change: swap, pending: isSwapping } = useChange(why);
  const { change: drop, pending: isDropping } = useChange(why);
  const { id: questionId, itemId, skillId } = question;

  return (
    <span className="text-muted-foreground flex shrink-0">
      {itemId && skillId && (
        <Button
          aria-label={t("Another question like this")}
          disabled={isSwapping}
          onClick={() => swap(() => swapQuestionAction({ assignmentId, questionId }))}
          size="icon"
          variant="ghost"
        >
          <RefreshCwIcon
            aria-hidden="true"
            className={cn(isSwapping && "animate-spin motion-reduce:animate-none")}
          />
        </Button>
      )}
      <Button
        aria-label={t("Remove this question")}
        disabled={isDropping}
        onClick={() =>
          drop(() => changeTestAction({ assignmentId, change: { kind: "drop", questionId } }))
        }
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </span>
  );
}

function DraftQuestion({
  assignmentId,
  number,
  question,
  skill,
}: {
  assignmentId: string;
  number: number;
  question: Question;
  skill: string | undefined;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const { choices, language, support, text } = question;
  const hasMore = choices.length > 0 || support.context !== null;

  const words = (
    <span className="flex min-w-0 flex-1 flex-col gap-x-6 gap-y-0.5 sm:flex-row sm:justify-between">
      <span className="leading-6 font-medium wrap-anywhere" lang={language}>
        <ItemLine locale={language} text={text} />
      </span>
      {skill && (
        <span className="text-muted-foreground text-sm leading-6 sm:max-w-48 sm:shrink-0 sm:text-end">
          {skill}
        </span>
      )}
    </span>
  );

  return (
    <li className="flex flex-col">
      <div className="flex items-start gap-1">
        <span
          aria-hidden="true"
          className="text-muted-foreground w-8 shrink-0 pt-3 font-mono text-sm leading-6 tabular-nums"
        >
          {number}
        </span>
        {hasMore ? (
          <button
            aria-controls={id}
            aria-expanded={isOpen}
            className="focus-visible:ring-ring/50 flex min-w-0 flex-1 rounded-lg py-3 text-start outline-none focus-visible:ring-[3px]"
            onClick={() => setIsOpen(!isOpen)}
            type="button"
          >
            {words}
          </button>
        ) : (
          <span className="flex min-w-0 flex-1 py-3">{words}</span>
        )}
        <span className="pt-1.5">
          <QuestionButtons assignmentId={assignmentId} question={question} />
        </span>
      </div>
      {isOpen && (
        <div className="flex flex-col gap-4 ps-9 pb-5" id={id}>
          <ItemSupport {...support} locale={language} />
          <TestChoices choices={choices} language={language} />
        </div>
      )}
    </li>
  );
}

/** The questions in the order they're asked. A press on one shows its answers. */
export function DraftQuestions({
  assignmentId,
  questions,
  skillNames,
}: Pick<TestPage, "questions" | "skillNames"> & { assignmentId: string }) {
  const t = useExtracted();
  // A test on one skill doesn't say it on every row.
  const hasSkills = new Set(questions.map(({ skillId }) => skillId)).size > 1;

  return (
    <ol
      aria-label={t({
        description: "[question-label] The questions of a test.",
        message: "Questions",
      })}
      className="divide-border/60 flex flex-col divide-y"
    >
      {questions.map((question, index) => (
        <DraftQuestion
          assignmentId={assignmentId}
          key={question.id}
          number={index + 1}
          question={question}
          skill={hasSkills && question.skillId ? skillNames[question.skillId] : undefined}
        />
      ))}
    </ol>
  );
}
