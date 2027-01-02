"use client";

import { MoreMenu } from "@/components/more-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { getLessonPath } from "@/lib/learn-paths";
import { type PracticeEnd, type SeenPractice } from "@zoonk/core/practice/see-practice";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { getFirstName } from "@zoonk/utils/first-name";
import {
  BookOpenIcon,
  FlameIcon,
  MessagesSquareIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { deleteAction, dropLineAction } from "./practice-actions";
import { PracticeResult } from "./practice-result";
import { useAgain } from "./use-again";
import { usePracticeAction } from "./use-practice-action";
import { WholeTalk, useWholeTalkWords } from "./whole-talk";

/** A try is nobody's to see, and with nothing said there's nothing to show. */
function canShow({ lines, tryOf }: SeenPractice): boolean {
  return !tryOf && lines.some(({ side }) => side === "person");
}

function useShowWords(whoAsked: string | null): string {
  const t = useExtracted();

  return whoAsked
    ? t({
        description:
          "Shows this practice to whoever asked to see one. {name} is that colleague, such as Leo.",
        message: "Show {name}",
        values: { name: getFirstName(whoAsked) },
      })
    : t({
        description: "Shows one practice to a colleague somebody picks next.",
        message: "Show it to somebody",
      });
}

/** What few people come for after a practice. */
function EndMenu({
  again,
  company,
  end,
  isAsked,
  moment,
  onRead,
  practice,
  runId,
  showHref,
  startOver,
}: {
  again: ReturnType<typeof useAgain>;
  company: string;
  end: PracticeEnd;
  /** Showing it is a button already. */
  isAsked: boolean;
  /** Where it turned, which is what trying again goes back to. */
  moment: number | undefined;
  onRead: () => void;
  practice: SeenPractice;
  runId: string;
  showHref: string;
  startOver: string;
}) {
  const t = useExtracted();
  const remove = usePracticeAction();
  const wholeTalk = useWholeTalkWords(practice.channel === "phone");
  const showWords = useShowWords(practice.whoAsked);
  const isWon = end.how === "agreed";

  return (
    <MoreMenu busy={remove.isBusy}>
      {canShow(practice) && !isAsked && (
        <DropdownMenuItem render={<LearnLink href={showHref} />}>
          <SendIcon aria-hidden="true" />
          {showWords}
        </DropdownMenuItem>
      )}
      {practice.lines.length > 0 && (
        <DropdownMenuItem onClick={onRead}>
          <MessagesSquareIcon aria-hidden="true" />
          {wholeTalk}
        </DropdownMenuItem>
      )}
      {end.review?.lessons.map(({ givenId, lessonId, title }) => (
        <DropdownMenuItem
          key={lessonId}
          render={<LearnLink href={getLessonPath({ company, givenId, lessonId })} />}
        >
          <BookOpenIcon aria-hidden="true" />
          {title}
        </DropdownMenuItem>
      ))}
      {isAsked && (
        <DropdownMenuItem disabled={again.isBusy} onClick={() => again.start(true)}>
          <FlameIcon aria-hidden="true" />
          {startOver}
        </DropdownMenuItem>
      )}
      {!isWon && moment !== undefined && (
        <DropdownMenuItem disabled={again.isBusy} onClick={() => again.start(practice.isHard)}>
          <RotateCcwIcon aria-hidden="true" />
          {startOver}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem
        onClick={() => remove.run(() => deleteAction({ company, runId }))}
        variant="destructive"
      >
        <Trash2Icon aria-hidden="true" />
        {t("Delete this practice")}
      </DropdownMenuItem>
    </MoreMenu>
  );
}

export function PracticeEndScreen({
  company,
  end,
  exitHref,
  isReviewing,
  onReview,
  practice,
  runId,
}: {
  company: string;
  end: PracticeEnd;
  exitHref: string;
  isReviewing: boolean;
  onReview: () => void;
  practice: SeenPractice;
  runId: string;
}) {
  const t = useExtracted();
  const { isHard, lines, situationId, whoAsked } = practice;
  const [isReading, setIsReading] = useState(false);
  const again = useAgain({ company, practice, runId });
  const drop = usePracticeAction();
  const showWords = useShowWords(whoAsked);
  const isWon = end.how === "agreed";
  const showHref = getCompanyPath(company, `/practice/run/${runId}/show`);
  const isAsked = isWon && canShow(practice) && whoAsked !== null;

  // Gone with its words after thirty days, and there's nothing left to go back into.
  const moment = lines.find(({ position }) => position === end.review?.moment)?.position;

  const done = t({ description: "[button] Leaves a finished screen.", message: "Done" });

  const harder = t({
    description:
      "A button after a practice that went well: the same conversation again, with somebody more upset.",
    message: "Harder",
  });

  const startOver = again.canBeHarder && isWon ? harder : t("Start again");

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions>
          {isAsked && (
            <LearnLink className={buttonVariants({ variant: "outline" })} href={showHref}>
              {showWords}
            </LearnLink>
          )}
          {isWon && !isAsked && (
            <Button busy={again.isBusy} onClick={() => again.start(true)} variant="outline">
              {startOver}
            </Button>
          )}
          {isWon ? (
            <TaskMainLink href={exitHref}>{done}</TaskMainLink>
          ) : (
            <>
              <LearnLink className={buttonVariants({ variant: "outline" })} href={exitHref}>
                {done}
              </LearnLink>
              <TaskMainButton
                busy={again.isBusy}
                onClick={() => (moment === undefined ? again.start(isHard) : again.goBack(moment))}
              >
                {t("Try again")}
              </TaskMainButton>
            </>
          )}
        </TaskActions>
      }
      headerEnd={
        <EndMenu
          again={again}
          company={company}
          end={end}
          isAsked={isAsked}
          moment={moment}
          onRead={() => setIsReading(true)}
          practice={practice}
          runId={runId}
          showHref={showHref}
          startOver={startOver}
        />
      }
    >
      <PracticeResult end={end} isReviewing={isReviewing} onReview={onReview} practice={practice}>
        {!end.counts && situationId && (
          <p className="text-muted-foreground text-sm">
            {t({
              description:
                "After a practice somebody left too soon for the company to count it as done.",
              message: "Too short to count",
            })}
          </p>
        )}
      </PracticeResult>
      {isReading && (
        <WholeTalk
          drop={{
            isBusy: drop.isBusy,
            onDrop: (position) =>
              drop.run(async () => {
                const failed = await dropLineAction({ company, position, runId });
                onReview();
                return failed;
              }),
          }}
          end={end}
          onClose={() => setIsReading(false)}
          practice={practice}
        />
      )}
    </TaskFrame>
  );
}
