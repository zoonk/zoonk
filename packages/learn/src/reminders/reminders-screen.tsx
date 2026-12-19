"use client";

import {
  type StudyReminderUpdateInput,
  type StudyReminderView,
} from "@zoonk/core/reminders/study-reminder-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { PauseIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { AccountAskMark } from "../_components/account-ask";
import { ListGroup } from "../_components/list-group";
import { NoticeCard } from "../_components/notice-card";
import { SettingRow, SwitchSettingRow } from "../_components/setting-rows";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { ReminderTimeReadout } from "./reminder-schedule";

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

type NewsletterProps = { onChange: (subscribed: boolean) => Promise<boolean>; subscribed: boolean };

function NewsletterSetting({
  address,
  onChange,
  subscribed,
}: NewsletterProps & { address: string | null }) {
  const t = useExtracted();
  const [shown, setShown] = useOptimistic(subscribed);
  const { run } = useOptimisticSave();

  return (
    <ListGroup>
      <SwitchSettingRow
        checked={shown}
        description={address}
        label={t({
          description:
            "A switch on the Reminders page: Zoonk's newsletter, emailed to the address shown under it.",
          message: "News and offers",
        })}
        onCheckedChange={(next) =>
          run(
            () => setShown(next),
            () => onChange(next),
          )
        }
      />
    </ListGroup>
  );
}

/** Push goes to the one phone picked in the Zoonk app; the web never asks for notifications. */
export function RemindersScreen({
  newsletter,
  reminder,
  save,
  signUpHref,
}: {
  newsletter?: NewsletterProps;
  reminder: StudyReminderView;
  save: (change: ReminderChange) => Promise<boolean>;
  signUpHref: string;
}) {
  const t = useExtracted();
  const [view, applyOptimistic] = useOptimistic(reminder, applyChange);
  const { run } = useOptimisticSave();
  const canChange = view.email.on || view.push.on;

  const change = (next: ReminderChange) =>
    run(
      () => applyOptimistic(next),
      () => save(next),
    );

  return (
    <div className="flex flex-col gap-7" data-slot="reminders-screen">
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

      <ReminderTimeReadout
        canChange={canChange}
        // Nothing is sent to a guest without the phone app, so no clock needs naming.
        namesZone={Boolean(view.email.address ?? view.push.phone)}
        onChange={(time) => change({ time })}
        time={view.time}
        timeZone={view.timeZone}
      />

      {view.quiet && (
        <NoticeCard>
          <PauseIcon aria-hidden="true" />
          {t("Paused while you’re away. Studying turns them back on.")}
        </NoticeCard>
      )}

      {newsletter && <NewsletterSetting address={view.email.address} {...newsletter} />}
    </div>
  );
}
