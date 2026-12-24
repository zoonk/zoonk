"use client";

import { PracticeButtons } from "@/components/practice/practice-buttons";
import { PracticeChat } from "@/components/practice/practice-chat";
import { PracticeHelp } from "@/components/practice/practice-help";
import { PracticeResult } from "@/components/practice/practice-result";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { NEED_PARAM, START_PATH } from "@/lib/site-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { TaskFrame, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { GiveToCompany } from "./give-it";
import { endTryAction, goBackTryAction, reviewTryAction } from "./try-actions";

type Review = NonNullable<SeenPractice["end"]>["review"];

/** One chat somebody tries before an account: the same one a company's people have, and then the way to them. */
export function VisitorPractice({
  company,
  need,
  place,
  practice,
  readyId,
  runId,
}: {
  /** Theirs already, which takes what they tried. Null: the account starts here. */
  company: string | null;
  need: string;
  /** Names a visitor's practice to our server, in place of a company's address. */
  place: string;
  practice: SeenPractice;
  readyId: string;
  runId: string;
}) {
  const t = useExtracted();
  const [review, setReview] = useState<Review>(null);
  const [isReviewing, startReview] = useTransition();
  const ending = usePracticeAction();
  const back = usePracticeAction();

  function askForReview() {
    startReview(async () => {
      const answer = await reviewTryAction(runId).catch(() => null);

      if (answer && "review" in answer) {
        setReview(answer.review);
      }
    });
  }

  function end() {
    ending.run(async () => {
      const failed = await endTryAction(runId);

      if (!failed) {
        askForReview();
      }

      return failed;
    });
  }

  if (practice.help) {
    return <PracticeHelp exitHref={START_PATH} help={practice.help} />;
  }

  if (!practice.end) {
    return (
      <PracticeChat
        company={place}
        exitHref={START_PATH}
        isEnding={ending.isBusy}
        onEnd={end}
        practice={practice}
        runId={runId}
      />
    );
  }

  const seen = { ...practice.end, review: review ?? practice.end.review };
  const moment = seen.how === "agreed" ? undefined : seen.review?.moment;

  return (
    <TaskFrame
      exitHref={START_PATH}
      footer={
        <PracticeButtons>
          {moment !== undefined && (
            <Button
              busy={back.isBusy}
              className="max-lg:flex-1"
              onClick={() => back.run(() => goBackTryAction({ position: moment, readyId, runId }))}
              size="xl"
              variant="outline"
            >
              {t("Go back to it")}
            </Button>
          )}
          {company ? (
            <GiveToCompany company={company} need={need} />
          ) : (
            <TaskMainLink href={`${NEW_COMPANY_PATH}?${NEED_PARAM}=${encodeURIComponent(need)}`}>
              {t({
                description:
                  "[button] Under a course or a conversation somebody tried before they had an account: it goes to their company.",
                message: "Give it to my team",
              })}
            </TaskMainLink>
          )}
        </PracticeButtons>
      }
      headerTitle={practice.title}
    >
      <PracticeResult
        end={seen}
        isReviewing={isReviewing}
        note={t({
          description:
            "Under how a practice went, for somebody trying it before an account. The next person is their team.",
          message: "Only you see how it went. Your team’s stay theirs too",
        })}
        onReview={askForReview}
        practice={practice}
      />
    </TaskFrame>
  );
}
