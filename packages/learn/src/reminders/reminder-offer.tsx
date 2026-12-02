"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { Switch } from "@zoonk/ui/components/switch";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { BellIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { CreateAccountLink } from "../_components/create-account-link";
import { useChangeSaveErrorMessage } from "../_components/save-error";
import { ReminderTimeSelect } from "./reminder-time";
import { useOtherZoneName } from "./reminder-zone";

export type ReminderOfferActions = {
  /** True only for the call that marked the offer shown. */
  claim: () => Promise<boolean>;
  load: () => Promise<StudyReminderView | null>;
  setEmailReminder: (input: { on: boolean; time: string }) => Promise<boolean>;
  signUpHref: string;
};

function useLoadedReminder(load: ReminderOfferActions["load"]) {
  const [reminder, setReminder] = useState<StudyReminderView | null>(null);

  useEffect(() => {
    void safeAsync(load).then(({ data }) => setReminder(data));
  }, [load]);

  return reminder;
}

export type ReminderClaim = "claimed" | "failed" | "unclaimed";

/**
 * Once per learner, and its answer only after the claim lands: an answer the server never heard
 * would be asked again at the next day's end. A claim that's refused (shown before, here or on
 * another device) or fails hides the row.
 */
export function useReminderClaim(claim: ReminderOfferActions["claim"] | undefined) {
  const [status, setStatus] = useState<ReminderClaim>("unclaimed");
  const started = useRef(false);

  const claimOnce = useCallback(() => {
    if (started.current || !claim) {
      return;
    }

    started.current = true;
    void safeAsync(claim).then(({ data }) => setStatus(data ? "claimed" : "failed"));
  }, [claim]);

  return { claimOnce, status };
}

function RowFrame({
  children,
  detail,
  labelId,
}: {
  children: React.ReactNode;
  detail: string;
  labelId: string;
}) {
  const t = useExtracted();

  return (
    <div
      className="border-border flex w-full items-center gap-3 border-y py-3"
      data-slot="reminder-row"
    >
      <BellIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium" id={labelId}>
          {t("Remind me")}
        </span>
        <span className="text-muted-foreground text-xs leading-5 wrap-anywhere">{detail}</span>
      </div>

      {children}
    </div>
  );
}

function EmailRow({
  setEmailReminder,
  suggestedTime,
  timeZone,
}: {
  setEmailReminder: ReminderOfferActions["setEmailReminder"];
  suggestedTime: string;
  timeZone: string;
}) {
  const t = useExtracted();
  const zone = useOtherZoneName(timeZone);
  const labelId = useId();
  const selectId = useId();
  const saveError = useChangeSaveErrorMessage();
  const [saved, setSaved] = useState({ on: false, time: suggestedTime });
  const [asked, setAsked] = useState(saved);
  const [isSaving, startSaving] = useTransition();

  const save = (next: { on: boolean; time: string }) => {
    setAsked(next);

    // A time picked while the switch is off is only what turning it on would save.
    if (!next.on && !saved.on) {
      setSaved(next);
      return;
    }

    startSaving(async () => {
      const { data } = await safeAsync(() => setEmailReminder(next));

      if (data) {
        setSaved(next);
      } else {
        setAsked(saved);
        showErrorToast(saveError);
      }
    });
  };

  return (
    <RowFrame
      detail={
        zone ??
        t({
          description: "Under “Remind me”: how the study reminder arrives and on which days.",
          message: "By email, on your study days",
        })
      }
      labelId={labelId}
    >
      <label className="sr-only" htmlFor={selectId}>
        {t("Reminder time")}
      </label>
      <ReminderTimeSelect
        disabled={isSaving}
        id={selectId}
        onChange={(time) => save({ ...asked, time })}
        time={asked.time}
      />
      <Switch
        aria-busy={isSaving || undefined}
        aria-labelledby={labelId}
        checked={asked.on}
        disabled={isSaving}
        onCheckedChange={(on) => save({ ...asked, on })}
      />
    </RowFrame>
  );
}

/**
 * The study reminder as one row with its time and a switch, answered where the day ends. A guest
 * gets the way to an account in the switch's place. Nothing until the reminder is read and the
 * offer is claimed for this visit.
 */
export function ReminderRow({
  actions,
  claim,
  time,
}: {
  actions: ReminderOfferActions;
  claim: ReminderClaim;
  time: string;
}) {
  const t = useExtracted();
  const reminder = useLoadedReminder(actions.load);
  const labelId = useId();

  if (!reminder || claim !== "claimed") {
    return null;
  }

  if (reminder.email.address) {
    return (
      <EmailRow
        setEmailReminder={actions.setEmailReminder}
        suggestedTime={time}
        timeZone={reminder.timeZone}
      />
    );
  }

  return (
    <RowFrame detail={t("By email, on your study days")} labelId={labelId}>
      <CreateAccountLink href={actions.signUpHref} />
    </RowFrame>
  );
}
