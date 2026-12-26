"use client";

import { useChange } from "@/components/use-change";
import { sayAwayAction } from "@/lib/actions/path-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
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
import { getFirstName } from "@zoonk/utils/first-name";
import { CalendarOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

export type AwayPerson = { id: string; isAway: boolean; name: string };

/** Why somebody is out is never asked. */
function AwaySheet({
  company,
  onClose,
  person: { id: personId, name },
}: {
  company: string;
  onClose: () => void;
  person: AwayPerson;
}) {
  const t = useExtracted();
  const id = useId();
  const today = useIsoToday();
  const { change, pending } = useChange();
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState<string | null>("");
  const isSet = until === null || until > from;

  return (
    <Drawer onOpenChange={(open) => !open && !pending && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Title of a sheet that says somebody at work is out for some days. {name} is them.",
              message: "{name} is away",
              values: { name: getFirstName(name) },
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">
          <Field>
            <FieldLabel htmlFor={`${id}-from`}>
              {t({
                description: "Label over the first day somebody at work is out.",
                message: "Away from",
              })}
            </FieldLabel>
            <Input
              className="w-44"
              id={`${id}-from`}
              onChange={(event) => event.target.value && setFrom(event.target.value)}
              type="date"
              value={from}
            />
          </Field>
          {until !== null && (
            <Field>
              <FieldLabel htmlFor={`${id}-until`}>
                {t({
                  description: "Label over the day somebody who is away comes back to work.",
                  message: "Back on",
                })}
              </FieldLabel>
              <Input
                className="w-44"
                id={`${id}-until`}
                min={from}
                onChange={(event) => setUntil(event.target.value)}
                type="date"
                value={until}
              />
            </Field>
          )}
          <SwitchSettingRow
            checked={until === null}
            label={t({
              description: "A switch: nobody knows which day somebody who is away comes back.",
              message: "Nobody knows yet",
            })}
            onCheckedChange={(checked) => setUntil(checked ? null : "")}
          />
          <p className="text-muted-foreground text-sm">
            {t({
              description:
                "In a sheet that says somebody at work is out for some days. Nothing here asks why.",
              message:
                "Nothing reaches them until they’re back. Their days move by the ones they miss.",
            })}
          </p>
        </DrawerContent>
        <DrawerFooter>
          <EnterButton
            busy={pending}
            disabled={!isSet}
            onClick={() =>
              change(() => sayAwayAction(company, { away: { from, until }, personId }), {
                onReady: onClose,
                refusals: {
                  beforeTheyCame: t({
                    description: "Somebody said a person was away before that person's first day.",
                    message: "They weren’t here yet on that day.",
                  }),
                },
              })
            }
            size="lg"
          >
            {t("Save")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

export function useAway({ company, person }: { company: string; person: AwayPerson }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const { change, pending } = useChange();

  const press = () =>
    person.isAway
      ? change(() => sayAwayAction(company, { away: null, personId: person.id }))
      : setIsOpen(true);

  return {
    item: (
      <DropdownMenuItem onClick={press}>
        <CalendarOffIcon aria-hidden="true" />
        {person.isAway
          ? t({
              description: "In a menu about somebody who is away: they're at work.",
              message: "They’re back",
            })
          : t({
              description: "In a menu about somebody: they're out for some days.",
              message: "Away",
            })}
      </DropdownMenuItem>
    ),
    pending,
    sheet: isOpen && (
      <AwaySheet company={company} onClose={() => setIsOpen(false)} person={person} />
    ),
  };
}
