"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { type PracticeEnd, type SeenPractice } from "@zoonk/core/practice/see-practice";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { EyeOffIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ComesBackRow, LessonRow } from "./after-rows";
import { deleteAction, dropLineAction, goBackAction, startChatAction } from "./practice-actions";
import { PracticeButtons } from "./practice-buttons";
import { GoalMark, OtherWords, QuietLine } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";

type Line = SeenPractice["lines"][number];

function useEndTitle({ end, name }: { end: PracticeEnd; name: string }): string {
  const t = useExtracted();

  if (end.how === "fedUp") {
    return t("{name} left the chat", { name });
  }

  if (end.how === "outOfTime") {
    return t("{name} had to go", { name });
  }

  return (
    end.review?.title ?? (end.how === "agreed" ? t("{name} said yes", { name }) : t("You ended it"))
  );
}

function Moment({ lines, review }: { lines: readonly Line[]; review: PracticeEnd["review"] }) {
  const t = useExtracted();
  const said = lines.filter(({ isDropped }) => !isDropped);
  const index = said.findIndex(({ position }) => position === review?.moment);
  const line = said[index];
  const before = said[index - 1];

  if (!review || !line) {
    return null;
  }

  return (
    <>
      <section className="ring-border flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-inset">
        <h2 className="text-sm font-semibold">{t("The moment")}</h2>
        <div className="flex flex-col gap-3">
          {before && <OtherWords words={before.words} />}
          <LearnerBubble>{line.words || "…"}</LearnerBubble>
        </div>
        {review.note && <p className="text-muted-foreground text-sm">{review.note}</p>}
      </section>
      <section className="flex flex-col gap-1.5">
        <h2 className="text-sm font-semibold">{t("Try this")}</h2>
        <p className="text-xl leading-7 font-semibold tracking-tight text-balance">
          {review.tryThis}
        </p>
      </section>
    </>
  );
}

function MomentSkeleton() {
  return (
    <div className="ring-border flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-inset">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-5 w-3/5" />
      <Skeleton className="h-10 w-2/5 self-end rounded-xl" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  );
}

function WholeChat({
  company,
  lines,
  onDropped,
  runId,
}: {
  company: string;
  lines: readonly Line[];
  onDropped: () => void;
  runId: string;
}) {
  const t = useExtracted();
  const drop = usePracticeAction();

  return (
    <Disclosure summary={t("The whole chat")}>
      <div className="flex flex-col gap-4 pt-3">
        {lines.map(({ isDropped, position, side, words }) =>
          side === "person" ? (
            <div className="flex flex-col items-end gap-1" key={position}>
              <LearnerBubble className={cn(isDropped && "line-through opacity-60")}>
                {words || "…"}
              </LearnerBubble>
              {!isDropped && (
                <Button
                  disabled={drop.isBusy}
                  onClick={() =>
                    drop.run(async () => {
                      const failed = await dropLineAction({ company, position, runId });
                      onDropped();
                      return failed;
                    })
                  }
                  size="xs"
                  variant="ghost"
                >
                  {t("I didn’t say that")}
                </Button>
              )}
            </div>
          ) : (
            <OtherWords key={position} words={words} />
          ),
        )}
      </div>
    </Disclosure>
  );
}

/** How it ended, the moment that turned it, and the way back into that moment. */
export function PracticeEndScreen({
  company,
  end,
  isReviewing,
  onReview,
  practice: { channel, comesBack, isHard, lines, person, situationId, whoAsked, workId },
  runId,
  title,
}: {
  company: string;
  end: PracticeEnd;
  isReviewing: boolean;
  onReview: () => void;
  practice: SeenPractice;
  runId: string;
  title: string;
}) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const heading = useEndTitle({ end, name });
  const again = usePracticeAction();
  const back = usePracticeAction();
  const remove = usePracticeAction();
  const home = getCompanyPath(company, "/practice");
  const isWon = end.how === "agreed";
  const moment = end.review?.moment;

  const first = lines.find(({ side }) => side === "person")?.position;

  // One of their own has no page to start from, so it goes back to its first line.
  const startAgain = (hard: boolean) =>
    again.run(async () => {
      if (situationId) {
        return startChatAction({ company, isHard: hard, situationId, workId });
      }

      return first === undefined
        ? ({ isFailed: true } as const)
        : goBackAction({ company, position: first, runId });
    });

  return (
    <TaskFrame
      exitHref={home}
      footer={
        <PracticeButtons>
          <Button
            busy={again.isBusy}
            className="max-lg:flex-1"
            onClick={() => startAgain(isWon || isHard)}
            size="xl"
            variant="outline"
          >
            {isWon && situationId ? t("Make it harder") : t("Start again")}
          </Button>
          {isWon || moment === undefined ? (
            <TaskMainLink href={home}>{t("Done")}</TaskMainLink>
          ) : (
            <TaskMainButton
              busy={back.isBusy}
              onClick={() => back.run(() => goBackAction({ company, position: moment, runId }))}
            >
              {t("Go back to it")}
            </TaskMainButton>
          )}
        </PracticeButtons>
      }
      headerTitle={title}
    >
      <header className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-title text-balance">{heading}</h1>
          <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
            {end.counts
              ? t("It counts. Only you see how it went")
              : t("Too short to count. Only you see how it went")}
          </QuietLine>
        </div>
        <ul className="flex flex-col gap-3">
          {end.goals.map(({ goal, isDone }) => (
            <li className="flex items-center gap-3" key={goal}>
              <GoalMark isDone={isDone} label={isDone ? t("Done") : t("Not yet")} />
              <span className={cn(!isDone && "text-muted-foreground")}>{goal}</span>
            </li>
          ))}
        </ul>
      </header>

      {end.hid && (
        <section className="bg-muted flex flex-col gap-2 rounded-2xl p-5">
          <h2 className="text-sm font-semibold">{t("What {name} didn’t tell you", { name })}</h2>
          <p>{end.hid}</p>
        </section>
      )}

      {isReviewing ? <MomentSkeleton /> : <Moment lines={lines} review={end.review} />}

      {!isReviewing && !end.review && lines.some(({ side }) => side === "person") && (
        <Button className="self-start" onClick={onReview} variant="outline">
          {t("Show me the moment it turned")}
        </Button>
      )}

      <ListGroup>
        {end.review?.lesson && <LessonRow company={company} lesson={end.review.lesson} />}
        {comesBack && <ComesBackRow byPhone={channel === "phone"} {...comesBack} />}
        {lines.some(({ side }) => side === "person") && (
          <ListRowLink href={getCompanyPath(company, `/practice/run/${runId}/show`)}>
            <ListRowIcon>
              <SendIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {whoAsked
                  ? t("Show this one to {name}", { name: getFirstName(whoAsked) })
                  : t("Show this one to somebody")}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
      </ListGroup>

      {lines.length > 0 && (
        <WholeChat company={company} lines={lines} onDropped={onReview} runId={runId} />
      )}

      <Button
        busy={remove.isBusy}
        className="text-muted-foreground self-start"
        icon={<Trash2Icon aria-hidden="true" />}
        onClick={() => remove.run(() => deleteAction({ company, runId }))}
        variant="ghost"
      >
        {t("Delete this practice")}
      </Button>
    </TaskFrame>
  );
}
