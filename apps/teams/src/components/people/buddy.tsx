"use client";

import { useChange } from "@/components/use-change";
import { changeBuddyAction } from "@/lib/actions/path-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getFirstName } from "@zoonk/utils/first-name";
import { HeartHandshakeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { PersonPicker } from "./person-picker";

export type MonthBuddy = { id: string; met: number; name: string; until: Date | null };
type Named = { id: string; name: string };

const FOUR_WEEKS = 28;

function useRefusals(): Record<string, string> {
  const t = useExtracted();

  return {
    dayPassed: t({
      description: "Somebody picked a day in the past.",
      message: "That day has passed. Pick another one.",
    }),
    themselves: t({
      description: "Somebody picked a new person as their own buddy.",
      message: "They can’t be their own buddy. Pick somebody else.",
    }),
  };
}

function BuddySheet({
  company,
  firstName,
  onAnother,
  onClose,
  personId,
  picked,
  today,
  until: first,
}: {
  company: string;
  firstName: string;
  onAnother: () => void;
  onClose: () => void;
  personId: string;
  picked: Named & { met?: number };
  today: Date;
  until: Date | null;
}) {
  const t = useExtracted();
  const id = useId();
  const refusals = useRefusals();
  const { change, pending } = useChange();

  const [until, setUntil] = useState(() =>
    toIsoDay(first && first >= today ? first : new Date(today.getTime() + FOUR_WEEKS * MS_PER_DAY)),
  );

  const save = (buddy: { id: string; until: string } | null) =>
    change(() => changeBuddyAction(company, { buddy, personId }), { onReady: onClose, refusals });

  return (
    <Drawer onOpenChange={(open) => !open && !pending && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Title of a sheet about who helps a new person settle in.",
              message: "{name}’s buddy",
              values: { name: firstName },
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">
          <ListRowButton onClick={onAnother}>
            <ListRowLeading>
              <PersonFace isNamed person={picked} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{picked.name}</ListRowTitle>
              {picked.met ? (
                <ListRowDescription>
                  {t("{count, plural, one {met once} other {met # times}}", { count: picked.met })}
                </ListRowDescription>
              ) : null}
            </ListRowContent>
          </ListRowButton>
          <Field>
            <FieldLabel htmlFor={id}>
              {t({
                description:
                  "Label over a day: somebody is reminded each week to meet a new person, up to it.",
                message: "Reminded to meet each week, until",
              })}
            </FieldLabel>
            <Input
              className="w-44"
              id={id}
              min={toIsoDay(today)}
              onChange={(event) => event.target.value && setUntil(event.target.value)}
              type="date"
              value={until}
            />
          </Field>
        </DrawerContent>
        <DrawerFooter>
          {first !== null && (
            <Button disabled={pending} onClick={() => save(null)} size="lg" variant="outline">
              {t({
                description: "[company-content] A new person has no buddy anymore.",
                id: "removeCompanyContent",
                message: "Remove",
              })}
            </Button>
          )}
          <EnterButton busy={pending} onClick={() => save({ id: picked.id, until })} size="lg">
            {t("Save")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** In the menu of somebody new: who helps them settle in, or picks who will. */
export function useBuddy({
  company,
  month,
  person: { id: personId, name },
}: {
  company: string;
  month: { buddy: MonthBuddy | null; today: Date } | null;
  person: Named;
}) {
  const t = useExtracted();
  const [picked, setPicked] = useState<(Named & { met?: number }) | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const firstName = getFirstName(name);

  if (!month) {
    return { item: null, sheet: null };
  }

  const { buddy, today } = month;

  const pickWords = t({
    description: "Title of a sheet that picks who helps a new person at work settle in.",
    message: "Pick a buddy for {name}",
    values: { name: firstName },
  });

  return {
    item: (
      <DropdownMenuItem onClick={() => (buddy ? setPicked(buddy) : setIsPicking(true))}>
        <HeartHandshakeIcon aria-hidden="true" />
        {buddy
          ? t({
              description:
                "{buddy} helps {name}, a new person at work, settle in. Both are first names.",
              message: "{buddy} is {name}’s buddy",
              values: { buddy: getFirstName(buddy.name), name: firstName },
            })
          : pickWords}
      </DropdownMenuItem>
    ),
    sheet: (
      <>
        {isPicking && (
          <PersonPicker
            busy={false}
            company={company}
            onClose={() => setIsPicking(false)}
            onPick={(person) => {
              setPicked(person);
              setIsPicking(false);
            }}
            title={pickWords}
          />
        )}
        {picked && !isPicking && (
          <BuddySheet
            company={company}
            firstName={firstName}
            onAnother={() => setIsPicking(true)}
            onClose={() => setPicked(null)}
            personId={personId}
            picked={picked}
            today={today}
            until={buddy?.until ?? null}
          />
        )}
      </>
    ),
  };
}
