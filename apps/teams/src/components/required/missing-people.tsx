"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { Day, useDayWords } from "@/components/given/day";
import { useAway } from "@/components/people/away-sheet";
import { AwayUntil } from "@/components/results/person";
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
import { CalendarOffIcon, EllipsisIcon, UndoIcon, UserMinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type Requirement } from "./part-words";
import { useWhatsLeftWords } from "./whats-left";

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
          "Title of a sheet that says somebody doesn't need one training until a day, such as since they took it elsewhere. {name} is that person.",
        message: "Excuse {name}",
        values: { name: person.name },
      })}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-until`}>
          {t({
            description: "Label over the day until which somebody is excused from a training.",
            message: "Until",
          })}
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

/** They're out, which stops everything of theirs, or excused from this one alone. */
function PersonMenu({ company, person, today }: { company: string; person: Person; today: Date }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const { excused, id, name, workId } = person;
  const isAway = excused?.isAway === true;
  const away = useAway({ company, person: { id, isAway, name } });

  const excuse = (until: string | null, why: string | null) =>
    workId &&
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
                values: { name },
              })}
              busy={pending || away.pending}
              edge="end"
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={away.press}>
            <CalendarOffIcon aria-hidden="true" />
            {away.label}
          </DropdownMenuItem>
          {workId && excused && !isAway && (
            <DropdownMenuItem onClick={() => excuse(null, null)}>
              <UndoIcon aria-hidden="true" />
              {t({
                description:
                  "Menu item: somebody excused from a training has to take it after all.",
                message: "Not excused anymore",
              })}
            </DropdownMenuItem>
          )}
          {workId && !excused && (
            <DropdownMenuItem onClick={() => setIsOpen(true)}>
              <UserMinusIcon aria-hidden="true" />
              {t({
                description:
                  "Menu item: somebody doesn't need this training until a day, such as since they took it elsewhere.",
                message: "Excuse from this one",
              })}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {away.sheet}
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

/** What keeps somebody from having it, or nothing for a thing they simply still have to do. */
function PersonState({
  person: { excused, hasStarted, left },
  today,
}: {
  person: Person;
  today: Date;
}) {
  const t = useExtracted();
  const leftWords = useWhatsLeftWords();
  const words = useDayWords(today);
  const until = excused?.until ? new Date(excused.until) : null;

  if (excused?.isAway) {
    return <AwayUntil awayUntil={until} today={today} />;
  }

  if (excused && until) {
    return [
      t({
        description: "Beside somebody who doesn't need a training for now. {day} is a date.",
        message: "Excused until {day}",
        values: { day: words(until, "sentence") },
      }),
      excused.why,
    ]
      .filter(Boolean)
      .join(". ");
  }

  if (left) {
    return leftWords[left];
  }

  return (
    hasStarted && t({ description: "Beside somebody who began a training.", message: "Started" })
  );
}

function MissingRow({ company, person, today }: { company: string; person: Person; today: Date }) {
  const due = person.dueOn && !person.excused ? new Date(person.dueOn) : null;

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <PersonAvatar person={person} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
        {(person.excused || person.left || person.hasStarted) && (
          <ListRowDescription>
            <PersonState person={person} today={today} />
          </ListRowDescription>
        )}
      </ListRowContent>
      {/* A day that passed isn't said: it's theirs to do, and never late. */}
      {due && due >= today && (
        <ListRowTrailing>
          <Day day={due} today={today} />
        </ListRowTrailing>
      )}
      <PersonMenu company={company} person={person} today={today} />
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
          description:
            "[goal-status] Over the names of the people who haven't taken a training yet.",
          id: "notYet",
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
