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
import { usePracticeAction } from "./use-practice-action";
import { useStartCall } from "./use-start-call";

/** How it ended, the moment that turned it, and the way back into that moment. */
export function PracticeEndScreen({
  company,
  end,
  isReviewing,
  onReview,
  practice,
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
  const { channel, comesBack, isHard, lines, situationId, whoAsked, workId } = practice;
  const isCall = channel === "phone";
  const byChat = usePracticeAction();
  const byPhone = useStartCall();
  const again = isCall ? byPhone : byChat;
  const backByChat = usePracticeAction();
  const backByPhone = useStartCall();
  const back = isCall ? backByPhone : backByChat;
  const drop = usePracticeAction();
  const remove = usePracticeAction();
  const home = getCompanyPath(company, "/practice");
  const isWon = end.how === "agreed";
  const moment = end.review?.moment;

  const first = lines.find(({ side }) => side === "person")?.position;

  // A call asks for the microphone in this press, so its page starts talking at once.
  // One of their own has no page to start from, so it goes back to its first line.
  const startAgain = (hard: boolean) =>
    again.run(async () => {
      if (situationId) {
        const start = isCall ? startCallAction : startChatAction;
        return start({ company, isHard: hard, situationId, workId });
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
        note={
          end.counts
            ? t("It counts. Only you see how it went")
            : t("Too short to count. Only you see how it went")
        }
        onReview={onReview}
        practice={practice}
      >
        <ListGroup>
          {end.review?.lesson && <LessonRow company={company} lesson={end.review.lesson} />}
          {comesBack && <ComesBackRow byPhone={isCall} {...comesBack} />}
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
      </PracticeResult>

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
