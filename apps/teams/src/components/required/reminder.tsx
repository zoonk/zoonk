"use client";

import { WriteSheet } from "@/components/people/write-sheet";
import { useWritten } from "@/components/results/use-written";
import { findWhoToRemindAction } from "@/lib/actions/required-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";
import { useState, useTransition } from "react";

type Person = { id: string; name: string };

/** So few that the button says their names. */
const NAMED = 2;

export type AskedReminder = {
  company: string;
  count: number;
  dueOn: Date | null;
  id: string;
  /** Null where they're too many for the page to bring: they're read at the press. */
  people: readonly Person[] | null;
  title: string;
  today: Date;
};

/** What a button or a menu says and opens, wherever it stands. */
export function useReminder({ company, count, dueOn, id, people, title, today }: AskedReminder) {
  const t = useExtracted();
  const format = useFormatter();
  const written = useWritten({ dueOn, minutes: null, title }, today);
  const [writingTo, setWritingTo] = useState<readonly Person[] | null>(null);
  const [isReading, startReading] = useTransition();

  const label =
    people && people.length <= NAMED
      ? t({
          description:
            "A button. Opens a message, already written, to one or two people who still have a training. {names} are their first names, such as “Ivy and Marcus”.",
          message: "Remind {names}",
          values: { names: format.list(people.map(({ name }) => getFirstName(name))) },
        })
      : t({
          description:
            "A button. Opens a message, already written, to the people who still have a training.",
          message: "{count, plural, one {Remind # person} other {Remind # people}}",
          values: { count },
        });

  const press = () => {
    if (people) {
      setWritingTo(people);
      return;
    }

    startReading(async () => {
      const { data } = await safeAsync(() => findWhoToRemindAction({ company, trainingId: id }));

      if (data && data.length > 0) {
        setWritingTo(data);
      } else {
        showErrorToast(t("Something went wrong. Try again."));
      }
    });
  };

  const close = () => setWritingTo(null);

  return {
    isReading,
    label,
    press,
    sheet: writingTo && (
      <WriteSheet
        about={{ id, kind: "training" }}
        company={company}
        onClose={close}
        onSent={close}
        people={writingTo}
        title={label}
        written={written}
      />
    ),
  };
}

export function Reminder({ isMain, ...asked }: AskedReminder & { isMain: boolean }) {
  const { isReading, label, press, sheet } = useReminder(asked);

  return (
    <>
      {isMain ? (
        <EnterButton busy={isReading} onClick={press}>
          {label}
        </EnterButton>
      ) : (
        <Button busy={isReading} onClick={press} size="xl" variant="outline">
          {label}
        </Button>
      )}
      {sheet}
    </>
  );
}
