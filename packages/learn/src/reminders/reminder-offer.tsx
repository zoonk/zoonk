"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Switch } from "@zoonk/ui/components/switch";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { BellIcon, ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useId, useRef, useState, useTransition } from "react";
import { CreateAccountLink } from "../_components/create-account-link";
import { useChangeSaveErrorMessage } from "../_components/save-error";
import { useFormatTimeOfDay } from "../_utils/time-format";
import { ReminderTimeSelect } from "./reminder-time";
import { useOtherZoneName } from "./reminder-zone";

export type ReminderOfferActions = {
  /** True only for the call that marked the offer shown. */
  claim: () => Promise<boolean>;
  setEmailReminder: (input: { on: boolean; time: string }) => Promise<boolean>;
  signUpHref: string;
};

type ReminderClaim = "claimed" | "failed" | "unclaimed";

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

export function useReminderAnswer({
  actions,
  time,
}: {
  actions: ReminderOfferActions | undefined;
  time: string;
}) {
  const saveError = useChangeSaveErrorMessage();
  const [saved, setSaved] = useState({ on: false, time });
  const [asked, setAsked] = useState(saved);
  const [isSaving, startSaving] = useTransition();

  const save = (next: { on: boolean; time: string }) => {
    if (!actions || isSaving) {
      return;
    }

    setAsked(next);

    // A time picked while the switch is off is only what turning it on would save.
    if (!next.on && !saved.on) {
      setSaved(next);
      return;
    }

    startSaving(async () => {
      const { data } = await safeAsync(() => actions.setEmailReminder(next));

      if (data) {
        setSaved(next);
      } else {
        setAsked(saved);
        showErrorToast(saveError);
      }
    });
  };

  return { asked, isSaving, save };
}

function EmailRow({
  answer,
  timeZone,
}: {
  answer: ReturnType<typeof useReminderAnswer>;
  timeZone: string;
}) {
  const t = useExtracted();
  const zone = useOtherZoneName(timeZone);
  const labelId = useId();
  const selectId = useId();
  const { asked, isSaving, save } = answer;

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
 * gets the way to an account in the switch's place. Nothing until the offer is claimed for this
 * visit.
 */
export function ReminderRow({
  actions,
  answer,
  reminder,
}: {
  actions: ReminderOfferActions;
  answer: ReturnType<typeof useReminderAnswer>;
  reminder: StudyReminderView;
}) {
  const t = useExtracted();
  const labelId = useId();

  if (reminder.email.address) {
    return <EmailRow answer={answer} timeZone={reminder.timeZone} />;
  }

  return (
    <RowFrame detail={t("By email, on your study days")} labelId={labelId}>
      <CreateAccountLink href={actions.signUpHref} />
    </RowFrame>
  );
}

/** The daily reminder a learner can be asked about, as the week's screen of a story carries it. */
export type ReminderAsk = { channel: "email" | "push"; time: string; timeZone: string };

export type ReminderAskActions = {
  /** Marks the learner as asked. True only for the call that did. */
  claim: () => Promise<boolean>;
  /** Where a learner without an account makes one first; null with an account. */
  signUpHref: string | null;
  turnOn: (input: Pick<ReminderAsk, "channel" | "time">) => Promise<boolean>;
};

/**
 * The ask as a story holds it while its screen and its bar both need the time. `claimOnce` runs as
 * the screen opens; a claim that's refused (asked before, here or on another device) or fails takes
 * the ask off the screen.
 */
export function useReminderAsk({
  actions,
  ask,
}: {
  actions: ReminderAskActions | undefined;
  ask: ReminderAsk | null;
}) {
  const { claimOnce, status } = useReminderClaim(actions?.claim);
  const [picked, setPicked] = useState<string | null>(null);

  if (!actions || !ask || status === "failed") {
    return { claimOnce, shown: null };
  }

  const time = picked ?? ask.time;

  return {
    claimOnce,
    shown: {
      ask: { ...ask, time },
      setTime: setPicked,
      signUpHref: actions.signUpHref,
      turnOn: () => actions.turnOn({ channel: ask.channel, time }),
    },
  };
}

export type ShownReminderAsk = NonNullable<ReturnType<typeof useReminderAsk>["shown"]>;

/** The time a daily reminder comes, large and editable in place, over how often and how it arrives. */
export function ReminderTimeReadout({
  className,
  shown: { ask, setTime },
}: {
  className?: string;
  shown: ShownReminderAsk;
}) {
  const t = useExtracted();
  const formatTime = useFormatTimeOfDay();
  const zone = useOtherZoneName(ask.timeZone);
  const selectId = useId();

  const label =
    ask.channel === "email"
      ? t({
          description:
            "Under a time of day: a study reminder comes by email every day at that time.",
          message: "Daily email reminder",
        })
      : t({
          description:
            "Under a time of day: a study reminder comes as a phone notification every day at that time.",
          message: "Daily push reminder",
        });

  return (
    <div
      className={cn("flex flex-col items-center gap-1.5", className)}
      data-slot="reminder-time-readout"
    >
      <span className="has-[select:hover]:bg-muted has-[select:focus-visible]:ring-ring/50 relative flex h-14 items-center gap-2 rounded-lg ps-3 pe-2 transition-colors has-[select:focus-visible]:ring-[3px]">
        <span aria-hidden="true" className="text-(length:--readout-size,2.75rem) leading-none">
          <BigQuantity>{formatTime(ask.time)}</BigQuantity>
        </span>
        <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-5" />
        <ReminderTimeSelect
          className="absolute inset-0 w-full opacity-0 *:data-[slot=native-select]:h-full"
          id={selectId}
          onChange={setTime}
          time={ask.time}
        />
      </span>
      <label className="text-muted-foreground text-xs leading-snug lg:text-sm" htmlFor={selectId}>
        {zone ? [label, zone].join(FACT_SEPARATOR) : label}
      </label>
    </div>
  );
}
