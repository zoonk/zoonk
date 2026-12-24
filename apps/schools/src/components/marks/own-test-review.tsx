"use client";

import { type OwnTest } from "@zoonk/core/schools/marks/see-own-test";
import { AnswerPair } from "@zoonk/learn/_components/answer-pair";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { ItemSetStimulus } from "@zoonk/learn/questions/item-set-stimulus";
import { ItemLine, ItemSupport, ItemText } from "@zoonk/learn/questions/item-text";
import { useTrueFalseLabels } from "@zoonk/learn/questions/use-true-false-labels";
import { WorkedSteps } from "@zoonk/learn/session/question-block/question-feedback";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleIcon, ClockIcon, ContrastIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Question = OwnTest["questions"][number];

const MARKS = {
  blank: { className: "text-muted-foreground", icon: CircleIcon },
  partly: { className: "text-muted-foreground", icon: ContrastIcon },
  right: { className: "text-success-text", icon: CheckIcon },
  waiting: { className: "text-muted-foreground", icon: ClockIcon },
  wrong: { className: "text-destructive-text", icon: XIcon },
} as const;

function useWentWords(): Record<Question["went"], string> {
  const t = useExtracted();

  return {
    blank: t({ description: "[answer-status] A question left with no answer.", message: "Blank" }),
    partly: t({ description: "[answer-status] Some of the points.", message: "Partly right" }),
    right: t({
      description: "[answer-status] A question answered right.",
      id: "ownTestRight",
      message: "Right",
    }),
    waiting: t({
      description: "[answer-status] The teacher hasn't read this answer yet.",
      message: "Your teacher is still reading it",
    }),
    wrong: t({
      description: "[answer-status] A question answered wrong.",
      id: "ownTestWrong",
      message: "Wrong",
    }),
  };
}

function QuestionRow({ question }: { question: Question }) {
  const words = useWentWords();
  const format = useFormatNumber();
  const { answerText } = useTrueFalseLabels("trueFalse");
  const { asked, outOf, points, right, steps, went, why, yours } = question;
  const { className, icon: Icon } = MARKS[went];

  const line = (text: string | null) => {
    const said = answerText({ answer: text, format: asked.format });
    return said === null ? null : <ItemLine text={said} />;
  };

  // A right answer shows once, as the student gave it.
  const isRight = went === "right";

  return (
    <li>
      <Collapsible defaultOpen={went === "wrong" || went === "partly"}>
        <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
          <ListRowLeading>
            <ListRowIcon>
              <Icon aria-hidden="true" className={className} />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle className="line-clamp-2 font-normal in-aria-expanded:line-clamp-none">
              <ItemLine text={asked.question} />
              <span className="sr-only">{`, ${words[went]}`}</span>
            </ListRowTitle>
          </ListRowContent>
          {outOf !== 1 && <ListRowTrailing>{`${format(points)}/${format(outOf)}`}</ListRowTrailing>}
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <div className="flex flex-col gap-3 pt-1 pb-4">
            {asked.set && <ItemSetStimulus continued={false} set={asked.set} />}
            <ItemSupport
              className="text-muted-foreground"
              context={asked.context}
              image={asked.image}
              visual={asked.visual}
            />
            <AnswerPair
              right={isRight ? line(yours ?? right) : line(right)}
              yours={isRight ? null : line(yours)}
            />
            <WorkedSteps steps={steps} />
            {why && <ItemText className="text-reading" text={why} />}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** A student's test after its results are out: how many, then each question with the right answer and why. */
export function OwnTestReview({
  back,
  test: { outOf, points, questions, reply, title },
}: {
  back: { href: string; label: string };
  test: OwnTest;
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  return (
    <PlaceChildPage back={back} title={title}>
      <BigQuantity>
        {t("{points} of {all}", { all: format(outOf), points: format(points) })}
      </BigQuantity>
      {reply && (
        <p className="max-w-column text-lg leading-8 wrap-anywhere whitespace-pre-line">{reply}</p>
      )}
      <ListGroup>
        <ol>
          {questions.map((question) => (
            <QuestionRow key={question.id} question={question} />
          ))}
        </ol>
      </ListGroup>
    </PlaceChildPage>
  );
}
