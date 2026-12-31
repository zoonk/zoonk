"use client";

import { useChange } from "@/components/use-change";
import { writeListEmailsAction } from "@/lib/actions/company-actions";
import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Field, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FirstPeople } from "./first-people";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];
type Person = List["needEmail"][number];

/** The page's main button sends it. */
export const EMAILS_FORM = "list-emails";

/** Somebody else's address is never theirs to start from, and one with a slip is. */
const toWritten = ({ isOf, written }: Person) => (isOf ? "" : (written ?? ""));

function EmailField({
  onChange,
  person,
  value,
}: {
  onChange: (email: string) => void;
  person: Person;
  value: string;
}) {
  const t = useExtracted();
  const { isOf, name, row, written } = person;
  const id = `email-${row}`;

  const wrong = isOf
    ? t({
        description:
          "Under somebody's name on a list, whose email there belongs to another person. {name} is that other person.",
        message: "{email} is {name}’s",
        values: { email: written ?? "", name: isOf },
      })
    : t({
        description: "Under a field with an email from a list that has a slip in it.",
        message: "This email isn’t complete",
      });

  return (
    <Field>
      <FieldLabel htmlFor={id}>{name}</FieldLabel>
      <Input
        aria-describedby={written ? `${id}-wrong` : undefined}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        id={id}
        inputMode="email"
        onChange={(event) => onChange(event.target.value)}
        placeholder={t({
          description: "The empty field's example of somebody's email at work.",
          message: "you@company.com",
        })}
        spellCheck={false}
        value={value}
      />
      {written && <FieldDescription id={`${id}-wrong`}>{wrong}</FieldDescription>}
    </Field>
  );
}

/** The emails somebody typed for whoever a list has none for, until they're saved on it. */
export function useTypedEmails({ company, list }: { company: string; list: List }) {
  const { change, pending } = useChange();
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  const valueOf = (person: Person) => typed[person.row] ?? toWritten(person);

  const fresh = list.needEmail.filter((person) => {
    const value = valueOf(person).trim();
    // One the list has already was looked at, whatever came of it.
    return value !== "" && value.toLowerCase() !== person.written?.toLowerCase();
  });

  return {
    isFresh: fresh.length > 0,
    pending,
    save: () =>
      change(() =>
        writeListEmailsAction(company, {
          emails: Object.fromEntries(fresh.map((person) => [person.row, valueOf(person)])),
          listId: list.id,
        }),
      ),
    type: ({ row }: Person, email: string) => setTyped({ ...typed, [row]: email }),
    valueOf,
  };
}

/** Whoever the list leaves out until they have an email of their own, each with a field for it. */
export function NeedEmails({
  emails: { isFresh, save, type, valueOf },
  people,
}: {
  emails: ReturnType<typeof useTypedEmails>;
  people: readonly Person[];
}) {
  const t = useExtracted();

  const drawFields = (some: readonly Person[]) => (
    <div className="flex flex-col gap-4 pt-1">
      {some.map((person) => (
        <EmailField
          key={person.row}
          onChange={(email) => type(person, email)}
          person={person}
          value={valueOf(person)}
        />
      ))}
    </div>
  );

  if (people.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Over the people of a list who have no email of their own on it, so they aren't added. Under it, a field for each one's email.",
          message:
            "{count, plural, one {# person won’t be added without an email} other {# people won’t be added without an email}}",
          values: { count: people.length },
        })}
      </PageSectionTitle>
      <form
        className="flex flex-col gap-4"
        id={EMAILS_FORM}
        onSubmit={(event) => {
          event.preventDefault();

          if (isFresh) {
            save();
          }
        }}
      >
        <FirstPeople draw={drawFields} people={people} />
      </form>
    </PageSection>
  );
}
