"use client";

import {
  type StudyReminderUpdateInput,
  type StudyReminderView,
} from "@zoonk/core/reminders/study-reminder-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { PauseIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { AccountAskMark } from "../_components/account-ask";
import { ListGroup } from "../_components/list-group";
import { NoticeCard } from "../_components/notice-card";
import { PageSectionFooter, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { SettingRow, SwitchSettingRow } from "../_components/setting-rows";
import { PageAsideNote } from "../_components/side-detail";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { ReminderTimeReadout, StudyDayMarks } from "./reminder-schedule";

export type ReminderChange = Pick<StudyReminderUpdateInput, "emailOn" | "pushOn" | "time">;

function applyChange(reminder: StudyReminderView, change: ReminderChange): StudyReminderView {
  return {
    ...reminder,
    email: { ...reminder.email, on: change.emailOn ?? reminder.email.on },
    push: { ...reminder.push, on: change.pushOn ?? reminder.push.on },
    time: change.time ?? reminder.time,
  };
}

function GuestEmailSetting({ signUpHref }: { signUpHref: string }) {
  const t = useExtracted();

  return (
    <SettingRow
      description={t("Create an account to get email reminders")}
      label={t("Email reminders")}
    >
      <PendingLink
        className={buttonVariants({ size: "lg", variant: "outline" })}
        data-account-ask
        href={signUpHref}
        icon={<UserPlusIcon aria-hidden="true" />}
      >
        {t("Create a free account")}
      </PendingLink>
      <AccountAskMark />
    </SettingRow>
  );
}

/** Push goes to the one phone picked in the Zoonk app; the web never asks for notifications. */
export function RemindersScreen({
  reminder,
  save,
  signUpHref,
  studyDays,
  studyDaysHref,
}: {
  reminder: StudyReminderView;
  save: (change: ReminderChange) => Promise<boolean>;
  signUpHref: string;
  /** The active plan's study days, 0 for Sunday; none without a plan. */
  studyDays: readonly number[] | null;
  /** Where the plan's days change. */
  studyDaysHref: string;
}) {
  const t = useExtracted();
  const [view, applyOptimistic] = useOptimistic(reminder, applyChange);
  const { run } = useOptimisticSave();
  const isOff = !(view.email.on || view.push.on);

  const change = (next: ReminderChange) =>
    run(
      () => applyOptimistic(next),
      () => save(next),
    );

  return (
    <div className="flex flex-col gap-7" data-slot="reminders-screen">
      <div className="flex flex-col gap-3">
        <ListGroup>
          {view.email.address ? (
            <SwitchSettingRow
              checked={view.email.on}
              description={view.email.address}
              label={t("Email reminders")}
              onCheckedChange={(emailOn) => change({ emailOn })}
            />
          ) : (
            <GuestEmailSetting signUpHref={signUpHref} />
          )}

          {view.push.phone && (
            <SwitchSettingRow
              checked={view.push.on}
              description={view.push.phone.label}
              label={t("Push notifications")}
              onCheckedChange={(pushOn) => change({ pushOn })}
            />
          )}
        </ListGroup>

        {!view.push.phone && (
          <PageAsideNote className="flex flex-col gap-3">
            <PageSectionHeader className="hidden xl:in-data-signed-in:flex">
              <PageSectionTitle>{t("Push notifications")}</PageSectionTitle>
            </PageSectionHeader>
            <PageSectionFooter>
              {t({
                description:
                  "Stands in for the Push notifications row: name them in the same words as that row",
                message: "To get push notifications, turn them on in the Zoonk phone app.",
              })}
            </PageSectionFooter>
          </PageAsideNote>
        )}
      </div>

      <div className={cn("flex flex-col gap-5 transition-opacity", isOff && "opacity-40")}>
        <ReminderTimeReadout
          disabled={isOff}
          // Nothing is sent to a guest without the phone app, so no clock needs naming.
          namesZone={Boolean(view.email.address ?? view.push.phone)}
          onChange={(time) => change({ time })}
          time={view.time}
          timeZone={view.timeZone}
        />
        {studyDays && <StudyDayMarks href={studyDaysHref} studyDays={studyDays} />}
      </div>

      {view.quiet && (
        <NoticeCard>
          <PauseIcon aria-hidden="true" />
          {t("Paused while you're away. Studying turns them back on.")}
        </NoticeCard>
      )}
    </div>
  );
}
