"use client";

import { useCompany } from "@/components/app/company-context";
import { useSheetHost } from "@/components/app/sheet-host";
import { ConfirmingPayment } from "@/components/billing/confirming-payment";
import { GiveMonthSheet } from "@/components/path/give-month";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { type Ground } from "@zoonk/learn/_components/ground";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { type GiveChoices, openGiveAction } from "./give-actions";
import { GiveForm } from "./give-form";
import { GiveWhat } from "./give-what";
import { type GiveFrom, type NamedThing } from "./giving";
import { useOpenByAddress } from "./use-open-by-address";

type Given = { company: string; from: GiveFrom; onGiven?: () => void; today: Date };

export function Give({
  busy = false,
  disabled = false,
  isMain = false,
  opensByAddress = false,
  size,
  ...given
}: Given & {
  busy?: boolean;
  disabled?: boolean;
  isMain?: boolean;
  /** For the one its page is about, which an address can lead straight to. */
  opensByAddress?: boolean;
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const t = useExtracted();
  const { openOn, press } = useGive(given);
  useOpenByAddress(({ hasPaid }) => openOn({ hasPaid }), opensByAddress);

  const { group, people } = given.from;

  const words =
    group || people
      ? t({
          description:
            "A button. On the page of a person or a team at work: opens what they can be given to learn or do.",
          message: "Give a course",
        })
      : t({
          description:
            "A button. Opens who gets a course, a conversation to practice or a language.",
          message: "Give it to…",
        });

  if (isMain && size) {
    return (
      <Button busy={busy} disabled={disabled} onClick={press} size={size}>
        {words}
      </Button>
    );
  }

  return isMain ? (
    <EnterButton busy={busy} disabled={disabled} onClick={press}>
      {words}
    </EnterButton>
  ) : (
    <Button busy={busy} disabled={disabled} onClick={press} size={size} variant="outline">
      {words}
    </Button>
  );
}

type Reading = ReturnType<typeof readChoices>;

async function readChoices(company: string): Promise<GiveChoices | null> {
  const { data: answer } = await safeAsync(() => openGiveAction({ company }));
  return answer?.status === "ready" ? answer.data : null;
}

export function useGive({ from, ...given }: Given) {
  const show = useSheetHost();

  const openOn = ({
    hasPaid = false,
    made = null,
  }: {
    hasPaid?: boolean;
    made?: NamedThing | null;
  }) =>
    show(
      <GiveSheet
        {...given}
        from={from}
        hasPaid={hasPaid}
        made={made}
        reading={readChoices(given.company)}
      />,
    );

  return { openOn, press: () => (from.take ? from.take((made) => openOn({ made })) : openOn({})) };
}

function GiveSheet({
  company,
  from,
  hasPaid,
  made,
  onGiven,
  reading,
  today,
}: Given & {
  /** They come back from paying, which may not be saved yet. */
  hasPaid: boolean;
  /** What `from.take` made. */
  made: NamedThing | null;
  reading: Reading;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(true);
  const [choices, setChoices] = useState<GiveChoices | null>(null);
  const [picked, setPicked] = useState<NamedThing | null>(made);
  const [month, setMonth] = useState<{ id: string; title: string } | null>(null);
  const [person] = from.people?.length === 1 ? from.people : [];
  const what = from.what ?? picked;
  const title = useSheetTitle({ from, what });
  const color = useCompany()?.current.color;

  const settle = useEffectEvent((read: GiveChoices | null) => {
    setChoices(read);

    if (!read) {
      setIsOpen(false);
      showErrorToast(t("Something went wrong. Try again."));
    }
  });

  useEffect(() => {
    void reading.then(settle);
  }, [reading]);

  return (
    <>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup opensOnField={false}>
          <SheetHeader>
            <div className="flex items-center gap-4">
              {what && isCovered(what) && (
                <CourseArt
                  className="aspect-square w-14 shrink-0"
                  ground={toGround(what, color)}
                  picture={what.picture ?? findPicture(what, choices)}
                />
              )}
              <DrawerTitle>{title}</DrawerTitle>
            </div>
          </SheetHeader>
          {hasPaid && <AfterPaying choices={choices} company={company} onRead={setChoices} />}
          {what ? (
            <GiveForm
              choices={choices}
              company={company}
              from={from}
              onBack={from.what || from.take ? undefined : () => setPicked(null)}
              onDone={() => {
                setIsOpen(false);
                onGiven?.();
              }}
              today={today}
              what={what}
            />
          ) : (
            <GiveWhat
              onMonth={
                person || from.group
                  ? (path) => {
                      setMonth(path);
                      setIsOpen(false);
                    }
                  : undefined
              }
              onPick={setPicked}
              things={choices?.things ?? null}
            />
          )}
        </DrawerPopup>
      </Drawer>
      {month && (
        <GiveMonthSheet
          company={company}
          group={from.group}
          onClose={() => setMonth(null)}
          path={month}
          person={person}
          targets={choices?.targets ?? null}
          today={today}
        />
      )}
    </>
  );
}

/** Until their payment is saved, which the form below waits for to give anything. */
function AfterPaying({
  choices,
  company,
  onRead,
}: {
  choices: GiveChoices | null;
  company: string;
  onRead: (choices: GiveChoices | null) => void;
}) {
  return (
    choices?.offer?.isPaying === false && (
      <DrawerContent className="pt-2 pb-6">
        <ConfirmingPayment
          company={company}
          onSaved={() => void readChoices(company).then(onRead)}
        />
      </DrawerContent>
    )
  );
}

/** A course and a practice have a picture. A task or a language is its words. */
function isCovered({ thing }: NamedThing): boolean {
  return thing.kind === "training" || thing.kind === "situation";
}

function toGround({ law, thing }: NamedThing, color: string | null | undefined): Ground {
  if (thing.kind === "situation") {
    return "conversation";
  }

  return law ? "neutral" : { company: color };
}

function findPicture({ thing }: NamedThing, choices: GiveChoices | null): LessonIcon | null {
  const { situations = [], trainings = [] } = choices?.things ?? {};

  const found =
    (thing.kind === "training" && trainings.find(({ id }) => id === thing.trainingId)) ||
    (thing.kind === "situation" && situations.find(({ id }) => id === thing.situationId));

  return found ? found.picture : null;
}

function useSheetTitle({ from, what }: { from: GiveFrom; what: NamedThing | null }): string {
  const t = useExtracted();
  const company = useCompany()?.current.name ?? "";
  const { group, people = [] } = from;

  if (what) {
    return what.title;
  }

  const name = group?.name ?? (people.length === 1 ? people[0]?.name : undefined);

  if (name) {
    return t({
      description:
        "Title of a sheet that gives a person or a team something to learn or do. {name} is that person or team.",
      message: "Give {name}",
      values: { name },
    });
  }

  return people.length > 0
    ? t("{count, plural, one {Give # person} other {Give # people}}", { count: people.length })
    : t({
        description:
          "Title of a sheet that gives people at a company something to learn or do. {name} is the company.",
        message: "Give at {name}",
        values: { name: company },
      });
}
