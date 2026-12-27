"use client";

import { type TestMaking } from "@/lib/tests/test-making";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { RefreshCwIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { QuestionRow } from "./question-row";
import { useTestReasons } from "./use-test-reasons";

type Question = Pick<
  TestPage["questions"][number],
  "id" | "itemId" | "language" | "skillId" | "support" | "text"
> & { choices: readonly { isRight: boolean; text: string | null }[] };

/** Another of the same skill and level, or none of it. Each is its own press, so neither waits for the other. */
function QuestionButtons({ making, question }: { making: TestMaking; question: Question }) {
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
          onClick={() => swap(() => making.swap(questionId))}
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
        onClick={() => drop(() => making.change({ kind: "drop", questionId }))}
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </span>
  );
}

/** The questions in the order they're asked. A press on one shows its answers. */
export function DraftQuestions<One extends Question>({
  making,
  questions,
  renderEnd,
  renderMark,
  skillNames,
}: {
  /** Null for one whose questions are somebody else's to change. */
  making: TestMaking | null;
  questions: readonly One[];
  /** What else can be done with one. */
  renderEnd?: (question: One) => React.ReactNode;
  /** What a question says of itself, beside what it asks for. */
  renderMark?: (question: One) => React.ReactNode;
  skillNames: TestPage["skillNames"];
}) {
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
        <QuestionRow
          detail={
            <>
              {renderMark?.(question)}
              {hasSkills && question.skillId && skillNames[question.skillId]}
            </>
          }
          end={
            <span className="flex shrink-0 items-center">
              {renderEnd?.(question)}
              {making && <QuestionButtons making={making} question={question} />}
            </span>
          }
          key={question.id}
          number={index + 1}
          question={question}
        />
      ))}
    </ol>
  );
}
