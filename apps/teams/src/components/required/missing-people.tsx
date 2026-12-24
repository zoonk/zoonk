"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { useDayWords } from "@/components/given/day";
import { useChange } from "@/components/use-change";
import { excusePersonAction } from "@/lib/actions/required-actions";
import { toIsoDay } from "@/lib/days";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { CalendarOffIcon, EllipsisIcon, UndoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type Requirement } from "./part-words";

type Person = Requirement["missing"][number];

/** More than these are for the course's own page of names. */
const SHOWN = 12;
const MAX_WHY = 200;

function ExcuseSheet({
  busy,
  onClose,
  onSave,
  person,
  today,
}: {
  busy: boolean;
  onClose: () => void;
  onSave: (excuse: { until: string; why: string | null }) => void;
  person: Person;
  today: Date;
}) {
  const t = useExtracted();
  const id = useId();
  const [until, setUntil] = useState(person.excused?.until ?? "");
  const [why, setWhy] = useState(person.excused?.why ?? "");

  return (
    <FactSheet
      busy={busy}
      disabled={until === ""}
      done={t("Save")}
      onClose={onClose}
      onDone={() => onSave({ until, why: why.trim() || null })}
      title={t({
        description:
          "Title of a sheet: somebody isn't at work for a while, so a training waits for them. {name} is that person.",
        message: "{name} is on leave",
        values: { name: person.name },
      })}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-until`}>
          {t({ description: "Label over the last day of somebody's leave.", message: "Until" })}
        </FieldLabel>
        <Input
          id={`${id}-until`}
          min={toIsoDay(today)}
          onChange={(event) => setUntil(event.target.value)}
          type="date"
          value={until}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-why`}>
          {t({
            description:
              "Label of a field: why somebody hasn't taken a training yet, for an inspector who asks.",
            message: "Why, in a few words. An inspector reads it.",
          })}
        </FieldLabel>
        <Input
          id={`${id}-why`}
          maxLength={MAX_WHY}
          onChange={(event) => setWhy(event.target.value)}
          value={why}
        />
      </Field>
    </FactSheet>
  );
}

function PersonMenu({
  company,
  person,
  today,
  workId,
}: {
  company: string;
  person: Person;
  today: Date;
  workId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);

  const excuse = (until: string | null, why: string | null) =>
    change(() => excusePersonAction({ company, input: { until, why, workId } }), {
      onReady: () => setIsOpen(false),
      refusals: {
        notYourself: t({
          description: "Whoever leads a team tried to excuse themselves from a training.",
          message: "Somebody else has to say it for you.",
        }),
      },
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description: "Names a menu about one person of a company.",
                message: "More about {name}",
                values: { name: person.name },
              })}
              busy={pending}
              edge="end"
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {person.excused ? (
            <DropdownMenuItem onClick={() => excuse(null, null)}>
              <UndoIcon aria-hidden="true" />
              {t({
                description: "Menu item: somebody came back from leave.",
                message: "They’re back",
              })}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => setIsOpen(true)}>
              <CalendarOffIcon aria-hidden="true" />
              {t({
                description: "Menu item: somebody isn't at work for a while.",
                message: "On leave",
              })}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {isOpen && (
        <ExcuseSheet
          busy={pending}
          onClose={() => setIsOpen(false)}
          onSave={({ until, why }) => excuse(until, why)}
          person={person}
          today={today}
        />
      )}
    </>
  );
}

/** What keeps somebody from having it, or null for a thing they simply still have to do. */
function usePersonState(person: Person, today: Date): string | null {
  const t = useExtracted();
  const words = useDayWords(today);

  if (person.excused) {
    const until = words(new Date(person.excused.until), "sentence");

    return [
      t({
        description: "Beside somebody a training waits for. {day} is a date.",
        message: "On leave until {day}",
        values: { day: until },
      }),
      person.excused.why,
    ]
      .filter(Boolean)
      .join(". ");
  }

  if (person.waitsForSheet) {
    return t({
      description:
        "Beside somebody who finished a training whose certificate is signed on paper, until its photo is there.",
      message: "Waiting for the signed sheet",
    });
  }

  return person.hasStarted
    ? t({ description: "Beside somebody who began a training.", message: "Started" })
    : null;
}

function MissingRow({ company, person, today }: { company: string; person: Person; today: Date }) {
  const state = usePersonState(person, today);
  const words = useDayWords(today);
  const due = person.dueOn && !person.excused ? new Date(person.dueOn) : null;

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <PersonAvatar person={person} size="default" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
        {state && <ListRowDescription>{state}</ListRowDescription>}
      </ListRowContent>
      {/* A day that passed isn't said: it's theirs to do, and never late. */}
      {due && due >= today && <ListRowTrailing>{words(due)}</ListRowTrailing>}
      {person.workId && (
        <PersonMenu company={company} person={person} today={today} workId={person.workId} />
      )}
    </ListRow>
  );
}

/** Who doesn't have it yet, the soonest day first. */
export function MissingPeople({
  company,
  people,
  today,
}: {
  company: string;
  people: Person[];
  today: Date;
}) {
  const t = useExtracted();
  const more = people.length - SHOWN;

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over the names of the people who haven't taken a training yet.",
          message: "Not yet",
        })}
      </PageSectionTitle>
      <ListGroup>
        {people.slice(0, SHOWN).map((person) => (
          <MissingRow company={company} key={person.id} person={person} today={today} />
        ))}
      </ListGroup>
      {more > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "Under a list of a team's first people: how many it leaves out.",
            message: "{count, plural, one {# more person} other {# more people}}",
            values: { count: more },
          })}
        </p>
      )}
    </PageSection>
  );
}
