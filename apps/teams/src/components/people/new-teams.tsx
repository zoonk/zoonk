"use client";

import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { CheckList } from "@zoonk/learn/onboarding/choice-list";
import { useExtracted } from "next-intl";

/** The teams a list makes, ticked. The people of an unticked one come with no team. */
export function NewTeams({
  onChange,
  out,
  teams,
}: {
  onChange: (id: string, isOut: boolean) => void;
  out: ReadonlySet<string>;
  teams: readonly { id: string; name: string; people: number }[];
}) {
  const t = useExtracted();

  const title = t({
    description: "Over the teams a list of people makes, which the company doesn't have yet.",
    message: "{count, plural, one {New team} other {New teams}}",
    values: { count: teams.length },
  });

  if (teams.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <CheckList
        choices={teams.map(({ id, name, people }) => ({
          description: t("{count, plural, one {# person} other {# people}}", { count: people }),
          label: name,
          value: id,
        }))}
        label={title}
        numberKeys={false}
        onChange={(ticked) => {
          const changed = teams.find(({ id }) => ticked.includes(id) === out.has(id));

          if (changed) {
            onChange(changed.id, !out.has(changed.id));
          }
        }}
        value={teams.flatMap(({ id }) => (out.has(id) ? [] : [id]))}
      />
    </PageSection>
  );
}
