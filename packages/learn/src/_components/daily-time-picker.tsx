"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { ShortcutKbd } from "@zoonk/ui/components/kbd";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { KEEP_TYPING_ATTRIBUTE, KEPT_READOUT_ATTRIBUTE } from "@zoonk/ui/lib/kept-typing-script";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronDownIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { getDailyTimes } from "../_utils/daily-times";
import { useFormatDuration } from "../_utils/time-format";

type TimeChoice = {
  disabled: boolean;
  minutes: number;
  onChange: (minutes: number) => void;
  saves: boolean;
};

/**
 * A closed select changes with the keyboard on some platforms (arrows, typing a time's first
 * letters), reporting each time on the way within the key's own event. Where each time picked saves
 * (`saves`), a time reached by keys waits for Enter and is dropped when focus leaves, so a click
 * elsewhere (Undo, a study day) never saves it first; a pick from the open list arrives later and
 * saves at once.
 */
function useTimeChoice({ disabled, minutes, onChange, saves }: TimeChoice) {
  const [moved, setMoved] = useState<number | null>(null);
  const byKey = useRef(false);

  const pick = (next: number) => {
    setMoved(null);

    if (!disabled && next !== minutes) {
      onChange(next);
    }
  };

  return {
    onBlur: () => setMoved(null),
    onChange: (event: React.ChangeEvent<HTMLSelectElement>) => {
      const next = Number(event.target.value);

      if (saves && byKey.current) {
        setMoved(disabled ? null : next);
      } else {
        pick(next);
      }
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLSelectElement>) => {
      // This Enter picks the time reached by keys, so the screen's own Enter action waits for the next one.
      if (event.key === "Enter" && moved !== null) {
        event.preventDefault();
        pick(moved);
        return;
      }

      byKey.current = true;

      setTimeout(() => {
        byKey.current = false;
      }, 0);
    },
    value: moved ?? minutes,
    waiting: moved !== null,
  };
}

export function TimeSelect({
  disabled = false,
  label,
  onChange,
  saves = false,
  value,
}: {
  disabled?: boolean;
  label: string;
  onChange: (minutes: number) => void;
  saves?: boolean;
  value: number;
}) {
  const formatDuration = useFormatDuration();
  const times = getDailyTimes(value);
  const { waiting, ...choice } = useTimeChoice({ disabled, minutes: value, onChange, saves });

  return (
    <NativeSelect
      aria-keyshortcuts={waiting ? shortcutKeys("main") : undefined}
      aria-label={label}
      disabled={disabled}
      focusableWhenDisabled
      {...choice}
    >
      {times.map((minutes) => (
        <NativeSelectOption key={minutes} value={minutes}>
          {formatDuration(minutes)}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

type DailyTimeProps = {
  disabled?: boolean;
  label: string;
  onChange: (minutes: number) => void;
  saves?: boolean;
  stale?: boolean;
  suggested?: number | null;
};

function TimeOptionLabel({ minutes, suggested }: { minutes: number; suggested: number | null }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const time = formatDuration(minutes);

  return minutes === suggested ? t("{time} (suggested)", { time }) : time;
}

function DailyTimeReadout({
  disabled = false,
  label,
  minutes,
  onChange,
  perDay = false,
  saves = false,
  stale = false,
  suggested = null,
}: DailyTimeProps & { minutes: number; perDay?: boolean }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const times = getDailyTimes(minutes, suggested);
  const { waiting, ...choice } = useTimeChoice({ disabled, minutes, onChange, saves });
  const kept = useKeptTyping({ value: choice.value });

  return (
    <div
      aria-busy={stale || disabled || undefined}
      className={cn(
        "hover:bg-muted has-[select:focus-visible]:ring-ring/50 relative -mx-2 w-fit rounded-lg px-2 transition-colors has-[select:focus-visible]:ring-[3px]",
        (stale || disabled) && "opacity-60",
        disabled && "hover:bg-transparent",
      )}
    >
      <span aria-hidden="true" className="flex items-baseline gap-2">
        <span {...{ [KEPT_READOUT_ATTRIBUTE]: kept[KEEP_TYPING_ATTRIBUTE] }}>
          {times.map((time) => (
            <span
              data-value={time}
              hidden={time !== choice.value}
              key={time}
              // Every time is drawn, so the kept-typing script shows one picked before the page hydrates.
              suppressHydrationWarning
            >
              <BigQuantity className="text-5xl">
                {perDay
                  ? t({
                      description: 'A daily study time, like "45 min a day".',
                      message: "{time} a day",
                      values: { time: formatDuration(time) },
                    })
                  : formatDuration(time)}
              </BigQuantity>
            </span>
          ))}
        </span>
        {!perDay && (
          <ChevronDownIcon className="text-muted-foreground -ms-1.5 size-5 shrink-0 translate-y-1" />
        )}
        {waiting && <ShortcutKbd shortcut="main" />}
      </span>

      <select
        aria-disabled={disabled || undefined}
        aria-keyshortcuts={waiting ? shortcutKeys("main") : undefined}
        aria-label={label}
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0 aria-disabled:pointer-events-none"
        {...choice}
        {...kept}
      >
        {times.map((time) => (
          <option key={time} value={time}>
            <TimeOptionLabel minutes={time} suggested={suggested} />
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The day's time between a minus and a plus, each a step through the times there are; the time
 * itself still opens the whole list.
 */
function DailyTimeStepper({ minutes, ...props }: DailyTimeProps & { minutes: number }) {
  const t = useExtracted();
  const times = getDailyTimes(minutes, props.suggested ?? null);
  const at = times.indexOf(minutes);
  const less = times[at - 1];
  const more = times[at + 1];
  const disabled = props.disabled ?? false;

  const step = (next: number | undefined) => {
    if (next !== undefined && !disabled) {
      props.onChange(next);
    }
  };

  return (
    <div className="flex items-center justify-between gap-4" data-slot="daily-time-stepper">
      <Button
        aria-label={t("Less time")}
        className="rounded-full"
        disabled={less === undefined}
        focusableWhenDisabled
        onClick={() => step(less)}
        size="icon-lg"
        variant="outline"
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <DailyTimeReadout minutes={minutes} perDay {...props} />
      <Button
        aria-label={t("More time")}
        className="rounded-full"
        disabled={more === undefined}
        focusableWhenDisabled
        onClick={() => step(more)}
        size="icon-lg"
        variant="outline"
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function DailyTimePicker({
  aside,
  minutes,
  stepper = false,
  titled = false,
  ...props
}: DailyTimeProps & {
  /** What the time picked gets the learner, at the row's end. */
  aside?: React.ReactNode;
  minutes: number | null;
  /** Between a minus and a plus, as a sheet that sets the time and little else draws it. */
  stepper?: boolean;
  titled?: boolean;
}) {
  const readout =
    minutes !== null &&
    (stepper ? (
      <DailyTimeStepper minutes={minutes} {...props} />
    ) : (
      <DailyTimeReadout minutes={minutes} {...props} />
    ));

  const time = minutes === null ? <Skeleton className="h-12 w-40" /> : readout;

  const picker = aside ? (
    <div className="flex items-end justify-between gap-4">
      {time}
      {aside}
    </div>
  ) : (
    time
  );

  if (!titled) {
    return picker;
  }

  return (
    <div className="flex flex-col gap-0.5">
      {/* The picker carries the name for screen readers (`label`); this is its visible title. */}
      <span aria-hidden="true" className="text-sm font-medium">
        {props.label}
      </span>

      {picker}
    </div>
  );
}

export function DailyTimeField({ defaultMinutes, name }: { defaultMinutes: number; name: string }) {
  const t = useExtracted();
  const [minutes, setMinutes] = useState(defaultMinutes);

  return (
    <>
      <DailyTimePicker label={t("Daily study time")} minutes={minutes} onChange={setMinutes} />
      <input name={name} type="hidden" value={minutes} />
    </>
  );
}
