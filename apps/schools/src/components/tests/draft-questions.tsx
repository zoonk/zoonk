"use client";

import { changeTestAction, swapQuestionAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { ItemLine } from "@zoonk/learn/questions/item-text";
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
  const { choices, language, text } = question;
  const isChoice = choices.length > 0;

  const words = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="leading-snug font-medium wrap-anywhere" lang={language}>
        <ItemLine locale={language} text={text} />
      </span>
      {skill && <span className="text-muted-foreground text-sm leading-snug">{skill}</span>}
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
        {isChoice ? (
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
        <div className="ps-8 pb-4" id={id}>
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

  return (
    <ol aria-label={t("Questions")} className="divide-border/60 flex flex-col divide-y">
      {questions.map((question, index) => (
        <DraftQuestion
          assignmentId={assignmentId}
          key={question.id}
          number={index + 1}
          question={question}
          skill={question.skillId ? skillNames[question.skillId] : undefined}
        />
      ))}
    </ol>
  );
}
