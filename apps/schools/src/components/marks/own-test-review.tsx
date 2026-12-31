"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTestToTakePath } from "@/lib/school-paths";
import { type OwnTest } from "@zoonk/core/schools/marks/see-own-test";
import { groupBySkill } from "@zoonk/core/schools/tests/by-skill";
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
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleIcon, ClockIcon, ContrastIcon, MinusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { SkillHeading } from "../tests/skill-heading";

type Question = OwnTest["questions"][number];

const MARKS = {
  blank: { className: "text-muted-foreground", icon: CircleIcon },
  dropped: { className: "text-muted-foreground", icon: MinusIcon },
  partly: { className: "text-muted-foreground", icon: ContrastIcon },
  right: { className: "text-success-text", icon: CheckIcon },
  waiting: { className: "text-muted-foreground", icon: ClockIcon },
  wrong: { className: "text-destructive-text", icon: XIcon },
} as const;

function useWentWords(): Record<Question["went"], string> {
  const t = useExtracted();

  return {
    blank: t({ description: "[answer-status] A question left with no answer.", message: "Blank" }),
    dropped: t({
      description: "[answer-status] A question that turned out to have no right answer.",
      message: "This question had a mistake",
    }),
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
  const t = useExtracted();
  const words = useWentWords();
  const format = useFormatNumber();
  const { answerText } = useTrueFalseLabels("trueFalse");
  const { asked, everyoneGot, outOf, points, right, steps, went, why, yours } = question;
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
            {everyoneGot && (
              <p className="text-muted-foreground text-sm">{t("Everyone got the point")}</p>
            )}
            <WorkedSteps steps={steps} />
            {why && <ItemText className="text-reading" text={why} />}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** What they got of one skill, then its questions. A test on nothing we can name is only its questions. */
function SkillQuestions({ questions, skill }: ReturnType<typeof groupBySkill<Question>>[number]) {
  const headingId = useId();
  const sum = (key: "outOf" | "points") => questions.reduce((all, one) => all + one[key], 0);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <SkillHeading id={headingId} outOf={sum("outOf")} points={sum("points")} skill={skill} />
      <ListGroup>
        <ol>
          {questions.map((question) => (
            <QuestionRow key={question.id} question={question} />
          ))}
        </ol>
      </ListGroup>
    </section>
  );
}

/** A student's test after its results are out: how many, then each question with the right answer and why, once it's their last try. */
export function OwnTestReview({
  assignmentId,
  back,
  hand,
  test: { mayTryAgain, outOf, points, questions, reply, title },
}: {
  assignmentId: string;
  back: { href: string; label: string };
  /** Asks for a person, from the corner it has on every page. */
  hand: React.ReactNode;
  test: OwnTest;
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  return (
    <PlaceChildPage actions={hand} back={back} title={title}>
      <BigQuantity>
        {t("{points} of {all}", { all: format(outOf), points: format(points) })}
      </BigQuantity>
      {reply && (
        <p className="max-w-column text-lg leading-8 wrap-anywhere whitespace-pre-line">{reply}</p>
      )}
      {mayTryAgain ? (
        <div className="flex flex-col items-start gap-4">
          <p className="text-muted-foreground text-base">
            {t("You’ll see the right answers after your last try")}
          </p>
          <SchoolLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={getTestToTakePath(assignmentId)}
          >
            {t({
              description: "Takes a test they already handed in once more.",
              message: "Try again",
            })}
          </SchoolLink>
        </div>
      ) : (
        <div className="flex flex-col gap-10 pt-4">
          {groupBySkill(questions).map((group) => (
            <SkillQuestions key={group.skill?.id ?? ""} {...group} />
          ))}
        </div>
      )}
    </PlaceChildPage>
  );
}
