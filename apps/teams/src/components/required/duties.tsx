"use client";

import { useConditionWords } from "@/components/laws/law-words";
import { TickCircle } from "@/components/tick-circle";
import { useChange } from "@/components/use-change";
import { tickDutyAction } from "@/lib/actions/required-actions";
import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type Place } from "@zoonk/core/requirements/where";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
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
import { type Requirement } from "./part-words";

type Ask = Extract<LawCard["asks"][number], { by: "company" }>;
type Done = Requirement["duties"][number]["done"];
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

/** What's kept here already is a check that nobody can take off. */
function TickButton({ ask, done, ...where }: InCompany & { ask: Ask; done: Done }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { pending, press } = useTick({ ask, done, ...where });

  if (done && done.how !== "ticked") {
    return (
      <span className="flex w-8 shrink-0 justify-end">
        <DoneMark />
        <span className="sr-only">
          {t({
            description: "[completion-status] Somebody did this.",
            id: "studyItemDone",
            message: "Done",
          })}
        </span>
      </span>
    );
  }

  return (
    <Button
      aria-label={t({
        description: "A button. Says something on a list is done. {title} is that thing.",
        message: "Mark “{title}” as done",
        values: { title: readWords(ask.todo, locale) },
      })}
      aria-pressed={done !== null}
      busy={pending}
      edge="end"
      onClick={() => press()}
      size="icon-sm"
      variant="ghost"
    >
      {done ? <DoneMark /> : <TickCircle />}
    </Button>
  );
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
  textIds,
  ...where
}: {
  ask: Ask;
  card: LawCard;
  company: string;
  done: Done;
  onClose: () => void;
  textIds: readonly string[];
  trainingId?: string;
}) {
  const locale = useAppLocale();
  const doneWords = useDoneWords();
  const { company, trainingId } = where;
  const cited = new Set(ask.from.map(({ text: id }) => id));
  const mine = card.texts.filter(({ id }) => cited.has(id));
  // On a card of several states, the first one it cites may be another state's.
  const text = mine.find(({ id }) => textIds.includes(id)) ?? mine[0];

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{readWords(ask.todo, locale)}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-3 pt-2 text-sm">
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
        {trainingId && (
          <SheetTick
            ask={ask}
            company={company}
            done={done}
            onClose={onClose}
            trainingId={trainingId}
          />
        )}
      </DrawerPopup>
    </Drawer>
  );
}

/** Before the training is on the company's list there's nothing to tick yet. */
export function Duties({
  askIds,
  card,
  company,
  duties,
  place,
  textIds,
  today,
  trainingId,
}: {
  /** The lines asked of this company. Left out, `duties` says which. */
  askIds?: readonly string[];
  card: LawCard;
  company: string;
  duties?: Requirement["duties"];
  /** Where it's read for, whose own name no line says again. */
  place?: Place;
  /** Of the card's texts, those of the law's own place. */
  textIds: readonly string[];
  today?: string;
  trainingId?: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const conditionOf = useConditionWords(place);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = card.asks.flatMap((ask) => {
    if (askIds && !askIds.includes(ask.id)) {
      return [];
    }

    const duty = duties ? duties.find(({ id }) => id === ask.id) : { done: null };
    return duty && ask.by === "company" ? [{ ask, done: duty.done }] : [];
  });

  const opened = rows.find(({ ask }) => ask.id === openId);

  return (
    rows.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Beside something a law asks that the company itself has to do, and no course can.",
            message: "Yours to do",
          })}
        </PageSectionTitle>
        <ListGroup>
          {rows.map(({ ask, done }) => (
            <div className="flex items-center gap-1" key={ask.id}>
              <ListRowButton
                chevron={!trainingId}
                className="flex-1"
                onClick={() => setOpenId(ask.id)}
              >
                <ListRowContent>
                  <ListRowTitle>{readWords(ask.todo, locale)}</ListRowTitle>
                  {(ask.for ?? ask.when) && (
                    <ListRowDescription>{conditionOf(ask, card)}</ListRowDescription>
                  )}
                </ListRowContent>
                {today && ask.since && ask.since > today && (
                  <ListRowTrailing>
                    {formatIsoDate({ isoDate: ask.since, locale, role: "row", today })}
                  </ListRowTrailing>
                )}
              </ListRowButton>
              {trainingId && (
                <TickButton ask={ask} company={company} done={done} trainingId={trainingId} />
              )}
            </div>
          ))}
        </ListGroup>
        {opened && (
          <DutySheet
            ask={opened.ask}
            card={card}
            company={company}
            done={opened.done}
            onClose={() => setOpenId(null)}
            textIds={textIds}
            trainingId={trainingId}
          />
        )}
      </PageSection>
    )
  );
}
