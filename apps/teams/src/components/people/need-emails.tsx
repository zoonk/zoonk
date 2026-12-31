"use client";

import { useChange } from "@/components/use-change";
import { writeListEmailsAction } from "@/lib/actions/company-actions";
import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];
type Person = List["needEmail"][number];

const SHOWN = 5;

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

/** Whoever the list leaves out until they have an email of their own, each with a field for it. */
export function NeedEmails({
  company,
  listId,
  people,
}: {
  company: string;
  listId: string;
  people: readonly Person[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});

  const valueOf = (person: Person) => typed[person.row] ?? toWritten(person);

  const isNew = (person: Person) => {
    const value = valueOf(person).trim();
    return value !== "" && value !== toWritten(person);
  };

  const fresh = people.filter((person) => isNew(person));
  const shown = people.length > SHOWN + 1 ? SHOWN : people.length;

  const drawFields = (some: readonly Person[]) => (
    <div className="flex flex-col gap-4">
      {some.map((person) => (
        <EmailField
          key={person.row}
          onChange={(email) => setTyped({ ...typed, [person.row]: email })}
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
        onSubmit={(event) => {
          event.preventDefault();

          change(() =>
            writeListEmailsAction(company, {
              emails: Object.fromEntries(
                fresh.map((person) => [String(person.row), valueOf(person)]),
              ),
              listId,
            }),
          );
        }}
      >
        {drawFields(people.slice(0, shown))}
        {people.length > shown && (
          <QuietDisclosure
            label={t({
              description: "[more-people] Opens the rest of a list of people.",
              id: "morePeople",
              message: "{count, number} more",
              values: { count: people.length - shown },
            })}
          >
            <div className="pt-4">{drawFields(people.slice(shown))}</div>
          </QuietDisclosure>
        )}
        <Button
          busy={pending}
          className="self-start"
          disabled={fresh.length === 0}
          type="submit"
          variant="outline"
        >
          {t({
            description: "A button. Saves the emails somebody typed for people of their list.",
            message: "Save emails",
          })}
        </Button>
      </form>
    </PageSection>
  );
}
