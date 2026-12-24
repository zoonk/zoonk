"use client";

import { useDayWords } from "@/components/given/day";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { changeBuddyAction } from "@/lib/actions/path-actions";
import { toIsoDay } from "@/lib/days";
import { getFirstName } from "@/lib/first-name";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type Buddy = { id: string; met: number; name: string; until: Date | null };
type Named = { id: string; name: string };

/** As long as a first month. */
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

/** Who, and until when they're reminded to meet. */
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
  picked: Named;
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
        <DrawerContent className="flex flex-col gap-6">
          <ListRowButton onClick={onAnother}>
            <ListRowLeading>
              <PersonAvatar person={picked} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{picked.name}</ListRowTitle>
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
          <EnterButton
            busy={pending}
            className="flex-1"
            onClick={() => save({ id: picked.id, until })}
            size="lg"
          >
            {t("Save")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** Who helps them settle in, and how many times they met. */
export function BuddyRow({
  buddy,
  company,
  firstName,
  personId,
  today,
}: {
  buddy: Buddy | null;
  company: string;
  firstName: string;
  personId: string;
  today: Date;
}) {
  const t = useExtracted();
  const dayOf = useDayWords(today);
  const [picked, setPicked] = useState<Named | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  return (
    <>
      <ListGroup>
        {buddy ? (
          <ListRowButton onClick={() => setPicked(buddy)}>
            <ListRowLeading>
              <PersonAvatar person={buddy} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "{buddy} helps {name}, a new person at work, settle in. Both are first names.",
                  message: "{buddy} is {name}’s buddy",
                  values: { buddy: getFirstName(buddy.name), name: firstName },
                })}
              </ListRowTitle>
              {buddy.until && buddy.until >= today && (
                <ListRowDescription>
                  {t({
                    description: "Under a new person's buddy. {day} is a date.",
                    message: "Until {day}",
                    values: { day: dayOf(buddy.until) },
                  })}
                </ListRowDescription>
              )}
            </ListRowContent>
            {buddy.met > 0 && (
              <ListRowTrailing>
                {t("{count, plural, one {met once} other {met # times}}", { count: buddy.met })}
              </ListRowTrailing>
            )}
          </ListRowButton>
        ) : (
          <ListRowButton onClick={() => setIsPicking(true)}>
            <ListRowIcon>
              <UserPlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "Row that picks who helps a new person at work settle in.",
                  message: "Pick a buddy for {name}",
                  values: { name: firstName },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
      </ListGroup>
      {isPicking && (
        <PersonPicker
          busy={false}
          company={company}
          onClose={() => setIsPicking(false)}
          onPick={(person) => {
            setPicked(person);
            setIsPicking(false);
          }}
          title={t({
            description: "Title of a sheet that picks who helps a new person at work settle in.",
            message: "Pick a buddy for {name}",
            values: { name: firstName },
          })}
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
  );
}
