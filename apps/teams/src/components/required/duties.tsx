"use client";

import { useConditionWords } from "@/components/laws/law-words";
import { useChange } from "@/components/use-change";
import { tickDutyAction } from "@/lib/actions/required-actions";
import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type Place } from "@zoonk/core/requirements/where";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Ask, type Done, type Duty } from "./list-own";
import { TaskRow, TickRow } from "./task-row";

type InCompany = { company: string; trainingId: string };

function useTick({ ask, company, done, trainingId }: InCompany & { ask: Ask; done: Done }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const press = (onReady?: () => void) =>
    change(
      () =>
        tickDutyAction({ company, input: { askId: ask.id, isDone: done === null, trainingId } }),
      {
        onReady,
        refusals: {
          already: t({
            description: "Somebody ticked something on a list that another person just ticked.",
            message: "Somebody did that a moment ago.",
          }),
        },
      },
    );

  return { pending, press };
}

function useDoneWords(): (done: NonNullable<Done>) => string {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ by, how, on }) => {
    if (how === "record") {
      return t({
        description: "Why the record of a training is ticked on the list of what a law asks.",
        message: "We keep each person’s record here.",
      });
    }

    const day = on ? formatIsoDate({ isoDate: on, locale, role: "sentence", today: on }) : "";

    return by
      ? t({
          description: "Who said that something on a list is done, and on which day.",
          message: "{name} ticked it on {day}.",
          values: { day, name: by },
        })
      : t({
          description: "On which day somebody said that something on a list is done.",
          message: "Ticked on {day}.",
          values: { day },
        });
  };
}

function SheetTick({
  onClose,
  ...given
}: InCompany & { ask: Ask; done: Done; onClose: () => void }) {
  const t = useExtracted();
  const { pending, press } = useTick(given);

  if (given.done && given.done.how !== "ticked") {
    return null;
  }

  return (
    <DrawerFooter>
      {given.done ? (
        <Button busy={pending} onClick={() => press(onClose)} size="lg" variant="outline">
          {t({
            description:
              "A button. Takes a check off something on a list: it isn't done after all.",
            message: "Not done yet",
          })}
        </Button>
      ) : (
        <EnterButton busy={pending} onClick={() => press(onClose)} size="lg">
          {t({
            description: "[completion-status] Somebody did this.",
            id: "studyItemDone",
            message: "Done",
          })}
        </EnterButton>
      )}
    </DrawerFooter>
  );
}

function DutySheet({
  ask,
  card,
  done,
  onClose,
  place,
  textIds,
  ...where
}: {
  ask: Ask;
  card: LawCard;
  company: string;
  done: Done;
  onClose: () => void;
  place?: Place;
  textIds: readonly string[];
  trainingId: string;
}) {
  const locale = useAppLocale();
  const conditionOf = useConditionWords(place);
  const condition = conditionOf(ask, card);
  const doneWords = useDoneWords();
  const { company, trainingId } = where;
  const cited = new Set(ask.from.map(({ text: id }) => id));
  // Never another state's: with none of its own, a line has no link.
  const text = card.texts.find(({ id }) => cited.has(id) && textIds.includes(id));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{readWords(ask.todo, locale)}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-3 pt-2 text-sm">
          {condition && <p className="text-muted-foreground">{condition}</p>}
          <p>{readWords(ask.words, locale)}</p>
          {done && <p className="text-muted-foreground">{doneWords(done)}</p>}
          {text && (
            <a
              className="text-muted-foreground flex min-h-11 w-fit items-center"
              href={text.url}
              rel="noreferrer"
              target="_blank"
            >
              <span className="soft-link">{text.name}</span>
            </a>
          )}
        </DrawerContent>
        <SheetTick
          ask={ask}
          company={company}
          done={done}
          onClose={onClose}
          trainingId={trainingId}
        />
      </DrawerPopup>
    </Drawer>
  );
}

function useChip(ask: Ask): string | undefined {
  const t = useExtracted();
  const today = useIsoToday();
  const locale = useAppLocale();

  return ask.since && ask.since > today
    ? t({
        description:
          "[starts-on] A label on something a company has to do by law, when the law asks it from a day still ahead. {day} is a date, such as Feb 18.",
        message: "From {day}",
        values: { day: formatIsoDate({ isoDate: ask.since, locale, role: "row", today }) },
      })
    : undefined;
}

function useSeeHow(): string {
  const t = useExtracted();

  return t({
    description:
      "A button beside something a law asks of the company itself, such as a poster to hang. Opens what it has to do, where it's ticked.",
    message: "See how",
  });
}

/** The same, where it's a page's one button. */
export function DutyButton(duty: Omit<React.ComponentProps<typeof DutySheet>, "onClose">) {
  const seeHow = useSeeHow();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <EnterButton onClick={() => setIsOpen(true)} size="lg">
        {seeHow}
      </EnterButton>
      {isOpen && <DutySheet {...duty} onClose={() => setIsOpen(false)} />}
    </>
  );
}

/** One thing a law asks that the company itself has to do, and no course can. */
function DutyRow({
  changeHref,
  ...duty
}: Omit<React.ComponentProps<typeof DutySheet>, "onClose"> & {
  /** What's new in its law, while that's about this one. */
  changeHref?: string;
}) {
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(false);
  const { ask, company, done, trainingId } = duty;
  const { pending, press } = useTick({ ask, company, done, trainingId });

  const task = {
    action: useSeeHow(),
    chip: useChip(ask),
    isDone: done !== null,
    picture: "sticky note",
    title: readWords(ask.todo, locale),
  } as const;

  const open = () => setIsOpen(true);

  if (changeHref) {
    return <TaskRow {...task} open={{ href: changeHref }} />;
  }

  return (
    <>
      {/* What our own records say is done isn't anybody's to tick. */}
      {done?.how === "record" ? (
        <TaskRow {...task} open={{ onClick: open }} />
      ) : (
        <TickRow {...task} busy={pending} onOpen={open} onTick={() => press()} />
      )}
      {isOpen && <DutySheet {...duty} onClose={() => setIsOpen(false)} />}
    </>
  );
}

export function DutyRows({
  change,
  duties,
  ...where
}: {
  card: LawCard;
  /** What changes in its law, and the page about it. */
  change?: { href: string; since: string };
  company: string;
  duties: readonly Duty[];
  /** Where it's read for, whose own name no line says again. */
  place?: Place;
  /** Of the card's texts, those of the law's own place. */
  textIds: readonly string[];
  trainingId: string;
}) {
  return duties.map(({ ask, done }) => (
    <DutyRow
      ask={ask}
      changeHref={change && ask.since === change.since ? change.href : undefined}
      done={done}
      key={ask.id}
      {...where}
    />
  ));
}
