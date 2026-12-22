"use client";

import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { useGoalSwitchTransition } from "@zoonk/learn/shell/goal-switcher";
import { switchGoal } from "@zoonk/learner-web/frame/switch-goal";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowRightLeftIcon, BellIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type ReminderGoal = { id: string; title: string };

export function ReminderGoalNotice({ goal }: { goal: ReminderGoal }) {
  const t = useExtracted();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [isSwitching, startSwitching] = useGoalSwitchTransition();

  const switchToGoal = () =>
    startSwitching(async () => {
      setFailed(false);

      const { data } = await safeAsync(() => answerHere(switchGoal(goal.id), openingHere()));
      const switched = data ?? "failed";

      if (switched === "left") {
        return;
      }

      if (switched !== "failed" && switched.answer) {
        router.replace("/today");
        return;
      }

      setFailed(true);
    });

  return (
    <NoticeCard data-slot="reminder-goal-notice">
      <BellIcon aria-hidden="true" />

      <NoticeCardContent>
        <NoticeCardTitle>
          {t("Your study reminder was for {goal}.", { goal: goal.title })}
        </NoticeCardTitle>

        <NoticeCardActions>
          <Button
            busy={isSwitching}
            icon={<ArrowRightLeftIcon aria-hidden="true" />}
            onClick={switchToGoal}
            size="sm"
            variant="outline"
          >
            {t("Switch")}
          </Button>
        </NoticeCardActions>

        {failed && (
          <p className="text-destructive-text mt-2 text-sm" role="alert">
            {t("We couldn’t switch goals. Try again.")}
          </p>
        )}
      </NoticeCardContent>
    </NoticeCard>
  );
}
