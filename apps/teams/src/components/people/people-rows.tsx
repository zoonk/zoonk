"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type TypedPerson = { email: string; id: number; name: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

/** More than one line, or cells of a sheet: a list, and never one field's words. */
const LIST = /[\n\t]/u;

const isEmpty = ({ email, name }: TypedPerson) => email.trim() === "" && name.trim() === "";

/** Somebody counts once their name and email are there. */
export const isWhole = ({ email, name }: TypedPerson) =>
  name.trim() !== "" && EMAIL.test(email.trim());

/** A line for each person, and always an empty one after the last. */
export function usePeopleRows() {
  const [rows, setRows] = useState<readonly TypedPerson[]>([{ email: "", id: 0, name: "" }]);

  const change = (id: number, typed: Partial<TypedPerson>) => {
    const changed = rows.map((row) => (row.id === id ? { ...row, ...typed } : row));
    const last = changed.at(-1);

    setRows(
      last && !isEmpty(last) ? [...changed, { email: "", id: last.id + 1, name: "" }] : changed,
    );
  };

  return {
    change,
    drop: (id: number) => setRows(rows.filter((row) => row.id !== id)),
    people: rows.filter((row) => !isEmpty(row)),
    rows,
  };
}

export function PeopleRows({
  onPasteList,
  rows: { change, drop, rows },
}: {
  onPasteList: (text: string) => void;
  rows: ReturnType<typeof usePeopleRows>;
}) {
  const t = useExtracted();

  const nameWords = t({
    description: "[profile-or-buddy-name] A field for a person's name.",
    message: "Name",
  });

  const emailWords = t({ description: "A field for a coworker's email.", message: "Work email" });

  const takeList = (event: React.ClipboardEvent) => {
    const text = event.clipboardData.getData("text").trim();

    if (LIST.test(text)) {
      event.preventDefault();
      onPasteList(text);
    }
  };

  return (
    <ul className="flex flex-col gap-6 sm:gap-2.5">
      {rows.map((row, index) => (
        <li className="relative flex items-start gap-3" key={row.id}>
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[3fr_4fr] sm:gap-3">
            <Input
              aria-label={`${nameWords}, ${index + 1}`}
              autoComplete="off"
              className="max-sm:pe-12"
              onChange={(event) => change(row.id, { name: event.target.value })}
              onPaste={takeList}
              placeholder={nameWords}
              value={row.name}
            />
            <Input
              aria-label={`${emailWords}, ${row.name || index + 1}`}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              inputMode="email"
              onChange={(event) => change(row.id, { email: event.target.value })}
              onPaste={takeList}
              placeholder={emailWords}
              spellCheck={false}
              value={row.email}
            />
          </div>
          <Button
            aria-label={t({
              description: "A button. Takes a line somebody typed about a person out of a list.",
              message: "Take out {name}",
              values: { name: row.name || row.email },
            })}
            className={cn(
              "max-sm:absolute max-sm:inset-e-0 max-sm:top-0",
              isEmpty(row) && "invisible",
            )}
            icon={<XIcon aria-hidden="true" />}
            onClick={() => drop(row.id)}
            size="icon-bar"
            variant="ghost"
          />
        </li>
      ))}
    </ul>
  );
}
