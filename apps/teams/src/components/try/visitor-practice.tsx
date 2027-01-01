"use client";

import { PracticeChat } from "@/components/practice/practice-chat";
import { PracticeHelp } from "@/components/practice/practice-help";
import { PracticeResult } from "@/components/practice/practice-result";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { usePracticeEnd } from "@/components/practice/use-practice-end";
import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { type GivingCompany } from "@/lib/giving-company";
import { NEED_PARAM } from "@/lib/site-paths";
import { getTriedPath } from "@/lib/try-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { GiveToCompany } from "./give-it";
import { endTryAction, goBackTryAction, reviewTryAction } from "./try-actions";

export function VisitorPractice({
  company,
  need,
  place,
  practice,
  runId,
}: {
  /** Null: the account starts here. */
  company: GivingCompany | null;
  need: string;
  /** Names a visitor's practice to our server, in place of a company's address. */
  place: string;
  practice: SeenPractice;
  runId: string;
}) {
  const t = useExtracted();
  const exitHref = getTriedPath(need);

  const { askForReview, end, ended, isEnding, isReviewing } = usePracticeEnd({
    askEnd: () => endTryAction(runId),
    askReview: () => reviewTryAction(runId),
    practice,
  });

  const back = usePracticeAction();

  if (practice.help) {
    return <PracticeHelp exitHref={exitHref} help={practice.help} />;
  }

  if (!ended) {
    return (
      <PracticeChat
        company={place}
        exitHref={exitHref}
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
      exitHref={exitHref}
      footer={
        <TaskActions>
          {moment !== undefined && (
            <Button
              busy={back.isBusy}
              onClick={() => back.run(() => goBackTryAction({ need, position: moment, runId }))}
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
    >
      <PracticeResult
        end={ended}
        isReviewing={isReviewing}
        onReview={askForReview}
        practice={practice}
      >
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under how a practice went, for somebody trying it before an account. The next person is their team.",
            message: "Only you see how it went. Your team’s stay theirs too",
          })}
        </p>
      </PracticeResult>
    </TaskFrame>
  );
}
