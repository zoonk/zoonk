"use client";

import {
  type StudyReminderUpdateInput,
  type StudyReminderView,
} from "@zoonk/core/reminders/study-reminder-contract";
import { Button } from "@zoonk/ui/components/button";
import { PauseIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { AccountAskMark } from "../_components/account-ask";
import { ListGroup } from "../_components/list-group";
import { NoticeCard } from "../_components/notice-card";
import { SettingRow, SwitchSettingRow } from "../_components/setting-rows";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { saveThenSignUp } from "./reminder-offer";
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

/** Asking for email is what the account is for, so it's on once they have one. */
function GuestEmailSetting({ onSignUp }: { onSignUp: () => Promise<boolean> }) {
  const t = useExtracted();
  const { isPending, run } = useOptimisticSave();

  return (
    <SettingRow
      description={t("Create an account to get email reminders")}
      label={t("Email reminders")}
    >
      <Button
        busy={isPending}
        data-account-ask
        icon={<UserPlusIcon aria-hidden="true" />}
        onClick={() => run(null, onSignUp)}
        size="lg"
        variant="outline"
      >
        {t("Create a free account")}
      </Button>
      <AccountAskMark />
    </SettingRow>
  );
}

type NewsletterProps = { onChange: (subscribed: boolean) => Promise<boolean>; subscribed: boolean };

function NewsletterSetting({ onChange, subscribed }: NewsletterProps) {
  const t = useExtracted();
  const [shown, setShown] = useOptimistic(subscribed);
  const { run } = useOptimisticSave();

  return (
    <ListGroup>
      <SwitchSettingRow
        checked={shown}
        label={t({
          description: "A switch on the Reminders page: Zoonk's newsletter, sent by email.",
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
          <GuestEmailSetting
            onSignUp={() => saveThenSignUp({ save: () => save({ emailOn: true }), signUpHref })}
          />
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

      {newsletter && <NewsletterSetting {...newsletter} />}
    </div>
  );
}
