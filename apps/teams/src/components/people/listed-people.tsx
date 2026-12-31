"use client";

import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { FirstPeople } from "./first-people";
import { PeopleChecks } from "./people-checks";

type Listed = { facts: readonly (string | null)[]; key: string; name: string };

export function EverybodyButton({
  isEverybody,
  onPick,
}: {
  isEverybody: boolean;
  onPick: (isEverybody: boolean) => void;
}) {
  const t = useExtracted();

  return (
    <Button edge="end" onClick={() => onPick(!isEverybody)} size="sm" variant="ghost">
      {isEverybody
        ? t({ description: "A button. Unmarks every person of a list.", message: "Nobody" })
        : t({ description: "A button. Marks every person of a list.", message: "Everybody" })}
    </Button>
  );
}

/** Everybody a list brings, ticked. Whoever is unticked isn't added. */
export function ListedPeople({
  onChange,
  out,
  people,
  title,
}: {
  onChange: (keys: readonly string[], isOut: boolean) => void;
  out: ReadonlySet<string>;
  people: readonly Listed[];
  title: string;
}) {
  const keys = people.map(({ key }) => key);
  const isEverybody = keys.every((key) => !out.has(key));

  if (people.length === 0) {
    return null;
  }

  const drawRows = (rows: readonly Listed[]) => (
    <PeopleChecks
      label={title}
      onChange={(ticked) => {
        const changed = rows.find(({ key }) => ticked.includes(key) === out.has(key));

        if (changed) {
          onChange([changed.key], !out.has(changed.key));
        }
      }}
      people={rows.map(({ facts, key, name }) => ({
        description: facts.filter(Boolean).join(", "),
        id: key,
        name,
      }))}
      value={rows.flatMap(({ key }) => (out.has(key) ? [] : [key]))}
    />
  );

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{title}</PageSectionTitle>
        {people.length > 1 && (
          <EverybodyButton isEverybody={isEverybody} onPick={(isAll) => onChange(keys, !isAll)} />
        )}
      </PageSectionHeader>
      <FirstPeople draw={drawRows} people={people} />
    </PageSection>
  );
}
