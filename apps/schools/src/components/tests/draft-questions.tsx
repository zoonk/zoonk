"use client";

import { type TestMaking } from "@/lib/tests/test-making";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { RefreshCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { QuestionRow } from "./question-row";
import { useTestReasons } from "./use-test-reasons";

type Question = Pick<
  TestPage["questions"][number],
  "id" | "itemId" | "language" | "skillId" | "support" | "text"
> & { choices: React.ComponentProps<typeof QuestionRow>["question"]["choices"] };

/** Another of the same skill and level, in its place. */
function SwapButton({ making, question }: { making: TestMaking; question: Question }) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const { id: questionId, itemId, skillId } = question;

  return (
    itemId &&
    skillId && (
      <Button
        aria-label={t("Another question like this")}
        className="text-muted-foreground"
        disabled={pending}
        onClick={() => change(() => making.swap(questionId))}
        size="icon"
        variant="ghost"
      >
        <RefreshCwIcon
          aria-hidden="true"
          className={cn(pending && "animate-spin motion-reduce:animate-none")}
        />
      </Button>
    )
  );
}

function TakeOutButton({ making, questionId }: { making: TestMaking; questionId: string }) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());

  return (
    <Button
      busy={pending}
      className="self-start"
      onClick={() => change(() => making.change({ kind: "drop", questionId }))}
      variant="outline"
    >
      {t({
        description: "[button] Takes a question out of a test.",
        id: "takeQuestionOut",
        message: "Take it out",
      })}
    </Button>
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
              {making && <SwapButton making={making} question={question} />}
            </span>
          }
          inside={making && <TakeOutButton making={making} questionId={question.id} />}
          key={question.id}
          number={index + 1}
          question={question}
        />
      ))}
    </ol>
  );
}
