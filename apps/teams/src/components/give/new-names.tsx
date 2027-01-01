"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type NewName = { email: string; id: string; name: string };

const MOST = 20;

export function toNewName(): NewName {
  return { email: "", id: crypto.randomUUID(), name: "" };
}

/** Somebody counts, in the price and the button, once their email is there. */
export function listWritten(names: readonly NewName[]): NewName[] {
  return names.filter(({ email, name }) => name.trim() !== "" && /\S+@\S+\.\S+/u.test(email));
}

/** For a company with nobody else in it yet: who gets it, by name and email, right where it's given. */
export function NewNames({
  names,
  onChange,
}: {
  names: readonly NewName[];
  onChange: (names: NewName[]) => void;
}) {
  const t = useExtracted();

  const change = (id: string, next: Partial<NewName>) =>
    onChange(names.map((one) => (one.id === id ? { ...one, ...next } : one)));

  const nameLabel = t({
    description: "[profile-or-buddy-name] A field with a person's name.",
    message: "Name",
  });

  const emailLabel = t({
    description: "A field with somebody's email at work.",
    message: "Work email",
  });

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="pb-2.5 text-sm font-medium">
        {t({
          description:
            "Over fields for the names and emails of whoever gets a course, at a company with nobody in it yet.",
          message: "Who gets it?",
        })}
      </legend>
      {names.map(({ email, id, name }) => (
        <div className="grid grid-cols-2 gap-2.5" key={id}>
          <Input
            aria-label={nameLabel}
            autoComplete="off"
            onChange={(event) => change(id, { name: event.target.value })}
            placeholder={nameLabel}
            value={name}
          />
          <Input
            aria-label={emailLabel}
            autoComplete="off"
            onChange={(event) => change(id, { email: event.target.value })}
            placeholder={emailLabel}
            type="email"
            value={email}
          />
        </div>
      ))}
      {names.length < MOST && (
        <Button
          className="w-fit"
          edge="start"
          onClick={() => onChange([...names, toNewName()])}
          size="sm"
          variant="ghost"
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "A button. One more line for a person's name and email.",
            message: "One more",
          })}
        </Button>
      )}
    </fieldset>
  );
}
