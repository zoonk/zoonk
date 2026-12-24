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
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ComesBackRow, LessonRow } from "./after-rows";
import {
  deleteAction,
  dropLineAction,
  goBackAction,
  startCallAction,
  startChatAction,
} from "./practice-actions";
import { PracticeButtons } from "./practice-buttons";
import { PracticeResult } from "./practice-result";
import { trySituationAction } from "./try-actions";
import { usePracticeAction } from "./use-practice-action";
import { useStartCall } from "./use-start-call";

/** How it ended, the moment that turned it, and the way back into that moment. */
export function PracticeEndScreen({
  company,
  end,
  exitHref,
  isReviewing,
  onReview,
  practice,
  runId,
  title,
}: {
  company: string;
  end: PracticeEnd;
  exitHref: string;
  isReviewing: boolean;
  onReview: () => void;
  practice: SeenPractice;
  runId: string;
  title: string;
}) {
  const t = useExtracted();
  const { channel, comesBack, isHard, lines, situationId, tryOf, whoAsked, workId } = practice;
  const isCall = channel === "phone";
  const byChat = usePracticeAction();
  const byPhone = useStartCall();
  const again = isCall ? byPhone : byChat;
  const backByChat = usePracticeAction();
  const backByPhone = useStartCall();
  const back = isCall ? backByPhone : backByChat;
  const drop = usePracticeAction();
  const remove = usePracticeAction();
  const isWon = end.how === "agreed";
  const moment = end.review?.moment;

  const first = lines.find(({ side }) => side === "person")?.position;

  const toNote = (): string => {
    if (tryOf) {
      return t("Only a try. Nobody else sees it");
    }

    return end.counts
      ? t("It counts. Only you see how it went")
      : t("Too short to count. Only you see how it went");
  };

  // One of their own has no page to start from, so it goes back to its first line.
  const startAgain = (hard: boolean) =>
    again.run(async () => {
      if (situationId) {
        const start = isCall ? startCallAction : startChatAction;
        return start({ company, isHard: hard, situationId, workId });
      }

      if (tryOf) {
        const tried = await trySituationAction({
          channel: isCall ? "phone" : "chat",
          company,
          isHard: hard,
          situationId: tryOf,
        });

        return tried.status === "ready" ? tried.data : ({ isFailed: true } as const);
      }

      return first === undefined
        ? ({ isFailed: true } as const)
        : goBackAction({ company, position: first, runId });
    });

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <PracticeButtons>
          <Button
            busy={again.isBusy}
            className="max-lg:flex-1"
            onClick={() => startAgain(isWon || isHard)}
            size="xl"
            variant="outline"
          >
            {isWon && (situationId || tryOf) ? t("Make it harder") : t("Start again")}
          </Button>
          {isWon || moment === undefined ? (
            <TaskMainLink href={exitHref}>{t("Done")}</TaskMainLink>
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
      <PracticeResult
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
        isReviewing={isReviewing}
        note={toNote()}
        onReview={onReview}
        practice={practice}
      >
        <ListGroup>
          {end.review?.lessons.map((lesson) => (
            <LessonRow company={company} key={lesson.lessonId} lesson={lesson} />
          ))}
          {comesBack && <ComesBackRow byPhone={isCall} {...comesBack} />}
          {!tryOf && lines.some(({ side }) => side === "person") && (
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
      </PracticeResult>

      <Button
        busy={remove.isBusy}
        className="text-muted-foreground self-start"
        edge="start"
        icon={<Trash2Icon aria-hidden="true" />}
        onClick={() => remove.run(() => deleteAction({ company, runId }))}
        variant="ghost"
      >
        {t("Delete this practice")}
      </Button>
    </TaskFrame>
  );
}
