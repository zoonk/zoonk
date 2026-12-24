"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { recordTaughtAction } from "@/lib/actions/proof-actions";
import { getRequirementPath } from "@/lib/required-paths";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type Photo, PhotoField } from "./photo-field";

type Person = { id: string; name: string };

const MAX_PLACE = 120;
const MAX_TEACHER = 200;

function WhoWasThere({
  company,
  here,
  onAdd,
  onChange,
  people,
}: {
  company: string;
  here: ReadonlySet<string>;
  onAdd: (person: Person) => void;
  onChange: (here: ReadonlySet<string>) => void;
  people: readonly Person[];
}) {
  const t = useExtracted();
  const [isAdding, setIsAdding] = useState(false);
  const isEverybody = people.length > 0 && people.every(({ id }) => here.has(id));

  const toggle = (id: string) => {
    const next = new Set(here);

    if (!next.delete(id)) {
      next.add(id);
    }

    onChange(next);
  };

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "Over the people of a company, to mark the ones who were in a training.",
            message: "Who was there",
          })}
        </PageSectionTitle>
        {people.length > 1 && (
          <Button
            edge="end"
            onClick={() => onChange(isEverybody ? new Set() : new Set(people.map(({ id }) => id)))}
            size="sm"
            variant="ghost"
          >
            {isEverybody
              ? t({ description: "[button] Unmarks every person of a list.", message: "Nobody" })
              : t({ description: "[button] Marks every person of a list.", message: "Everybody" })}
          </Button>
        )}
      </PageSectionHeader>
      <ListGroup>
        {people.map((person) => (
          <ListRowButton
            aria-pressed={here.has(person.id)}
            chevron={false}
            key={person.id}
            onClick={() => toggle(person.id)}
          >
            <ListRowLeading>
              <PersonAvatar person={person} size="default" />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{person.name}</ListRowTitle>
            </ListRowContent>
            <span className="self-center">
              <StatusMark status={here.has(person.id) ? "done" : "todo"} />
            </span>
          </ListRowButton>
        ))}
        <ListRowButton chevron={false} onClick={() => setIsAdding(true)}>
          <ListRowIcon>
            <PlusIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description: "[button] Adds a person of the company to who was in a training.",
                message: "Somebody else",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      {isAdding && (
        <PersonPicker
          busy={false}
          company={company}
          onClose={() => setIsAdding(false)}
          onPick={(person) => {
            onAdd(person);
            setIsAdding(false);
          }}
          title={t({
            description: "Over the people of a company, to mark the ones who were in a training.",
            message: "Who was there",
          })}
        />
      )}
    </PageSection>
  );
}

function TaughtFields({
  onChange,
  today,
  value: { at, by, day },
}: {
  onChange: (changed: Partial<{ at: string; by: string; day: string }>) => void;
  today: string;
  value: { at: string; by: string; day: string };
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <div className="grid gap-5 sm:grid-cols-3">
      <Field>
        <FieldLabel htmlFor={`${id}-day`}>
          {t({ description: "Label over the day a training happened.", message: "Day" })}
        </FieldLabel>
        <Input
          id={`${id}-day`}
          max={today}
          onChange={(event) => onChange({ day: event.target.value })}
          type="date"
          value={day}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-at`}>
          {t({
            description: "Label of a field: the room or address where a training happened.",
            message: "Where",
          })}
        </FieldLabel>
        <Input
          id={`${id}-at`}
          maxLength={MAX_PLACE}
          onChange={(event) => onChange({ at: event.target.value })}
          value={at}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-by`}>
          {t({
            description: "Label of a field: the person who taught a training in a room.",
            message: "Taught by",
          })}
        </FieldLabel>
        <Input
          id={`${id}-by`}
          maxLength={MAX_TEACHER}
          onChange={(event) => onChange({ by: event.target.value })}
          value={by}
        />
      </Field>
    </div>
  );
}

/** The part a screen can't teach: the day, the place, who taught it and who was there. */
export function RecordTaught({
  company,
  people,
  today,
  trainingId,
}: {
  company: string;
  /** Whoever still has it to do. */
  people: readonly Person[];
  /** The day it is at the company. */
  today: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [taught, setTaught] = useState({ at: "", by: "", day: today });
  const [added, setAdded] = useState<readonly Person[]>([]);
  const [here, setHere] = useState<ReadonlySet<string>>(new Set());
  const [photo, setPhoto] = useState<Photo | null>(null);
  const listed = [...people, ...added];
  const { at, by, day } = taught;

  const record = () =>
    change(
      () =>
        recordTaughtAction({
          company,
          input: {
            at: at.trim(),
            by: by.trim(),
            day,
            personIds: [...here],
            sheet: photo?.url,
            trainingId,
          },
        }),
      {
        onReady: () => router.push(getRequirementPath(company, trainingId)),
        refusals: {
          notYet: t({
            description: "Somebody recorded a training with a day in the future.",
            message: "That day hasn’t come yet.",
          }),
          notYourself: t({
            description: "Whoever leads a team recorded their own training.",
            message: "Somebody else has to record yours.",
          }),
        },
      },
    );

  return (
    <>
      <TaughtFields
        onChange={(changed) => setTaught({ ...taught, ...changed })}
        today={today}
        value={taught}
      />
      <WhoWasThere
        company={company}
        here={here}
        onAdd={(person) => {
          if (!listed.some(({ id }) => id === person.id)) {
            setAdded([...added, person]);
          }

          setHere(new Set([...here, person.id]));
        }}
        onChange={setHere}
        people={listed}
      />
      <PhotoField company={company} onChange={setPhoto} photo={photo} whose="company">
        {t({
          description: "[button] Takes a photo of the paper that people in a training signed.",
          message: "Photo of the signed sheet",
        })}
      </PhotoField>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            disabled={here.size === 0 || !at.trim() || !by.trim() || !day}
            onClick={record}
            size="xl"
          >
            {t({
              description: "[button] Records a training that a person taught in a room.",
              message:
                "{count, plural, =0 {Record it} one {Record # person} other {Record # people}}",
              values: { count: here.size },
            })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
