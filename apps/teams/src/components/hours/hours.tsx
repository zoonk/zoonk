"use client";

import { useChange } from "@/components/use-change";
import { type WorkingHours, workingHoursSchema } from "@zoonk/core/teams/messages/working-hours";
import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { formatWeekdayName } from "@zoonk/utils/date-format";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { changeHoursAction } from "./hours-actions";

type Group = { hours: WorkingHours | null; id: string; name: string };

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const SUNDAY = 7;

/** The browser's own filled clock is left out: an hour is typed, and a phone opens its picker by itself. */
const TIME_CLASS = "flex-1 sm:w-24 sm:flex-none [&::-webkit-calendar-picker-indicator]:hidden";

function HoursRow({
  company,
  groupId,
  hasOthers,
  hours: saved,
  name,
}: {
  company: string;
  /** Null for everybody with no hours of their own. */
  groupId: string | null;
  /** Rows under it end with a button, whose room it keeps. */
  hasOthers: boolean;
  hours: WorkingHours;
  name: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change } = useChange();
  const [hours, setHours] = useOptimistic(saved);

  const save = (next: WorkingHours | null) =>
    change(() => {
      if (next) {
        setHours(next);
      }

      return changeHoursAction({ company, input: { groupId, hours: next } });
    });

  const toggle = (day: number) => {
    const days = hours.days.includes(day)
      ? hours.days.filter((other) => other !== day)
      : [...hours.days, day].toSorted((a, b) => a - b);

    // With no day at all nobody would ever hear anything.
    if (days.length > 0) {
      save({ ...hours, days });
    }
  };

  const setTime = (part: "from" | "to", time: string) => {
    const next = { ...hours, [part]: time };

    if (workingHoursSchema.safeParse(next).success) {
      save(next);
    }
  };

  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <legend className="sr-only">{name}</legend>
      {hasOthers && (
        <span aria-hidden="true" className="w-full text-sm font-medium">
          {name}
        </span>
      )}
      <ChoiceChips className="grid w-full grid-cols-7 gap-1 sm:flex sm:w-auto sm:gap-1.5">
        {DAYS.map((day) => (
          <ChoiceChip
            aria-label={formatWeekdayName({ locale, weekday: day % SUNDAY })}
            className="px-0 sm:w-11"
            key={day}
            onPressedChange={() => toggle(day)}
            pressed={hours.days.includes(day)}
          >
            {formatWeekdayName({ locale, weekday: day % SUNDAY, width: "short" })}
          </ChoiceChip>
        ))}
      </ChoiceChips>
      <span className="flex w-full items-center gap-2 sm:w-auto">
        <Input
          aria-label={t({
            description: "[clock-time] When work starts, in a field with a time.",
            message: "Starts at",
          })}
          className={TIME_CLASS}
          onChange={(event) => setTime("from", event.target.value)}
          type="time"
          value={hours.from}
        />
        <Input
          aria-label={t({
            description: "[clock-time] When work ends, in a field with a time.",
            message: "Ends at",
          })}
          className={TIME_CLASS}
          onChange={(event) => setTime("to", event.target.value)}
          type="time"
          value={hours.to}
        />
        {groupId ? (
          <Button
            aria-label={t({
              description: "A button. A team stops having working hours of its own.",
              message: "Use everyone’s hours for {name}",
              values: { name },
            })}
            edge="end"
            onClick={() => save(null)}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : (
          hasOthers && <span aria-hidden="true" className="size-7.5" />
        )}
      </span>
    </fieldset>
  );
}

export function Hours({
  company,
  groups,
  hours,
}: {
  company: string;
  groups: readonly Group[];
  hours: WorkingHours;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const own = groups.filter((group) => group.hours !== null);
  const others = groups.filter((group) => group.hours === null);

  const add = (groupId: string) =>
    change(() => changeHoursAction({ company, input: { groupId, hours } }));

  return (
    <>
      <div className="flex flex-col gap-7">
        <HoursRow
          company={company}
          groupId={null}
          hasOthers={own.length > 0}
          hours={hours}
          name={
            own.length > 0
              ? t({
                  description: "Working hours of everybody whose team has none of its own.",
                  message: "Everyone else",
                })
              : t({ description: "Working hours of the whole company.", message: "Everyone" })
          }
        />
        {own.map(
          (group) =>
            group.hours && (
              <HoursRow
                company={company}
                groupId={group.id}
                hasOthers
                hours={group.hours}
                key={group.id}
                name={group.name}
              />
            ),
        )}
      </div>
      {others.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                busy={pending}
                className="self-start"
                icon={<PlusIcon aria-hidden="true" />}
                variant="outline"
              />
            }
          >
            {t({
              description: "Picks a team to give working hours of its own.",
              message: "A team with other hours",
            })}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {others.map(({ id, name }) => (
              <DropdownMenuItem key={id} onClick={() => add(id)}>
                {name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
