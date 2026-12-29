"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { untilStillHere } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { currentVisit } from "@zoonk/utils/page-visit";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useId, useRef, useState } from "react";
import { useFormatTimeOfDay } from "../_utils/time-format";
import { ReminderTimeSelect } from "./reminder-time";
import { useOtherZoneName } from "./reminder-zone";

type ReminderClaim = "claimed" | "failed" | "unclaimed";

function useReminderClaim(claim: ReminderAskActions["claim"] | undefined) {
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

/** The daily reminder a learner can be asked about, as the week's screen of a story carries it. */
export type ReminderAsk = { channel: "email" | "push"; time: string; timeZone: string };

export type ReminderAskActions = {
  /** Marks the learner as asked. True only for the call that did. */
  claim: () => Promise<boolean>;
  /** Where a learner without an account makes one, with what they turned on saved for it; null with one. */
  signUpHref: string | null;
  turnOff: (channel: ReminderAsk["channel"]) => Promise<boolean>;
  turnOn: (input: Pick<ReminderAsk, "channel" | "time">) => Promise<boolean>;
};

/** Saves what the learner turned on, then opens the login; false when it didn't save. */
export async function saveThenSignUp({
  save,
  signUpHref,
}: {
  save: () => Promise<boolean>;
  signUpHref: string;
}): Promise<boolean> {
  const isSameVisit = currentVisit();

  if (!(await save())) {
    return false;
  }

  if (!isSameVisit()) {
    return true;
  }

  globalThis.location.assign(signUpHref);
  await untilStillHere();
  return true;
}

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
  const leftToSignUp = useRef(false);

  if (!actions || !ask || status === "failed") {
    return { claimOnce, shown: null };
  }

  const { signUpHref } = actions;
  const time = picked ?? ask.time;
  const save = () => actions.turnOn({ channel: ask.channel, time });

  return {
    claimOnce,
    shown: {
      ask: { ...ask, time },
      /** "Not now" after coming back from the login takes back what was saved on the way there. */
      decline: () => {
        if (leftToSignUp.current) {
          leftToSignUp.current = false;
          void safeAsync(() => actions.turnOff(ask.channel));
        }
      },
      setTime: setPicked,
      signsUp: signUpHref !== null,
      turnOn: async () => {
        if (signUpHref === null) {
          return save();
        }

        leftToSignUp.current = true;
        return saveThenSignUp({ save, signUpHref });
      },
    },
  };
}

export type ShownReminderAsk = NonNullable<ReturnType<typeof useReminderAsk>["shown"]>;

/** The time a daily reminder comes, large and editable in place, over how often and how it arrives. */
export function ReminderTimeReadout({ shown: { ask, setTime } }: { shown: ShownReminderAsk }) {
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
    <div className="flex flex-col items-center gap-1.5" data-slot="reminder-time-readout">
      <span className="has-[select:hover]:bg-muted has-[select:focus-visible]:ring-ring/50 relative flex h-14 items-center gap-2 rounded-lg ps-3 pe-2 transition-colors has-[select:focus-visible]:ring-[3px]">
        <span aria-hidden="true">
          <BigQuantity className="text-(length:--readout-size,2.75rem) leading-none">
            {formatTime(ask.time)}
          </BigQuantity>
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
