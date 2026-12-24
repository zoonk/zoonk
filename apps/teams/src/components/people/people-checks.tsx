"use client";

import { CheckList } from "@zoonk/learn/onboarding/choice-list";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";

type Checked = { description?: string; id: string; name: string };

/** People with a tick each, wherever several are picked. */
export function PeopleChecks({
  label,
  onChange,
  people,
  value,
}: {
  label: string;
  onChange: (ids: string[]) => void;
  people: readonly Checked[];
  value: readonly string[];
}) {
  // One size for the whole list, so every name starts on one edge.
  const size = people.some(({ description }) => description) ? "default" : "sm";

  return (
    <CheckList
      choices={people.map((person) => ({
        label: (
          <span className="flex min-w-0 items-center gap-3">
            <PersonAvatar person={person} size={size} />
            <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center">
              <span className="sm:flex-1">{person.name}</span>
              {person.description && (
                <span className="text-muted-foreground truncate text-xs font-normal sm:w-64 sm:text-sm">
                  {person.description}
                </span>
              )}
            </span>
          </span>
        ),
        value: person.id,
      }))}
      label={label}
      numberKeys={false}
      onChange={onChange}
      value={value}
    />
  );
}
