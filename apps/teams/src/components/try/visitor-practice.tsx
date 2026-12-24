"use client";

import { PracticeChat } from "@/components/practice/practice-chat";
import { PracticeHelp } from "@/components/practice/practice-help";
import { PracticeResult } from "@/components/practice/practice-result";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { usePracticeEnd } from "@/components/practice/use-practice-end";
import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { NEED_PARAM, START_PATH } from "@/lib/site-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { GiveToCompany } from "./give-it";
import { endTryAction, goBackTryAction, reviewTryAction } from "./try-actions";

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

  const { askForReview, end, ended, isEnding, isReviewing } = usePracticeEnd({
    askEnd: () => endTryAction(runId),
    askReview: () => reviewTryAction(runId),
    practice,
  });

  const back = usePracticeAction();

  if (practice.help) {
    return <PracticeHelp exitHref={START_PATH} help={practice.help} />;
  }

  if (!ended) {
    return (
      <PracticeChat
        company={place}
        exitHref={START_PATH}
        isEnding={isEnding}
        onEnd={end}
        practice={practice}
        runId={runId}
      />
    );
  }

  const moment = ended.how === "agreed" ? undefined : ended.review?.moment;

  return (
    <TaskFrame
      exitHref={START_PATH}
      footer={
        <TaskActions>
          {moment !== undefined && (
            <Button
              busy={back.isBusy}
              onClick={() => back.run(() => goBackTryAction({ position: moment, readyId, runId }))}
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
                  "A button. Under a course or a conversation somebody tried before they had an account: it goes to their company.",
                message: "Give it to my team",
              })}
            </TaskMainLink>
          )}
        </TaskActions>
      }
      headerTitle={practice.title}
    >
      <PracticeResult
        end={ended}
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
