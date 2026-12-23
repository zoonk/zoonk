import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { capitalizeFirst } from "@zoonk/utils/string";
import { PenLineIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { UnfinishedGoalLink } from "./unfinished-goal-link";

export type UnfinishedGoal = { draftId: string; prompt: string };

export async function UnfinishedGoalNotice({ goal }: { goal: UnfinishedGoal }) {
  const t = await getExtracted();

  return (
    <section aria-label={t("A goal you started")}>
      <NoticeCard>
        <PenLineIcon aria-hidden="true" />

        <NoticeCardContent>
          <NoticeCardTitle className="line-clamp-2">{capitalizeFirst(goal.prompt)}</NoticeCardTitle>
          <NoticeCardDescription>{t("You didn’t finish setting this up.")}</NoticeCardDescription>

          <NoticeCardActions>
            <UnfinishedGoalLink draftId={goal.draftId} />
          </NoticeCardActions>
        </NoticeCardContent>
      </NoticeCard>
    </section>
  );
}
