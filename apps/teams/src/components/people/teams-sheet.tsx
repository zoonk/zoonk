"use client";

import { useChange } from "@/components/use-change";
import { changeGroupPeopleAction } from "@/lib/actions/company-actions";
import { CheckList } from "@zoonk/learn/onboarding/choice-list";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { NewTeam } from "./new-team";
import { type PickedPerson } from "./picking";
import { SaveSheet } from "./save-sheet";

export type Team = { id: string; name: string };

/** The teams somebody is in, or several people at once: a tick puts everybody in, and none takes everybody out. */
export function TeamsSheet({
  company,
  onClose,
  onSaved = onClose,
  people,
  teams,
}: {
  company: string;
  onClose: () => void;
  onSaved?: () => void;
  people: readonly PickedPerson[];
  teams: readonly Team[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [made, setMade] = useState<readonly Team[]>([]);
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [first] = people;

  const countIn = (teamId: string) =>
    people.filter(({ groups }) => groups.some(({ id }) => id === teamId)).length;

  const isIn = (teamId: string) => changed.get(teamId) ?? countIn(teamId) === people.length;
  const listed = [...teams, ...made.filter(({ id }) => !teams.some((team) => team.id === id))];
  const personIds = people.map(({ id }) => id);

  const describe = (teamId: string) => {
    const count = countIn(teamId);

    if (count > 0 && changed.get(teamId) === false) {
      return t({
        description: "Under a team somebody just unticked: whoever is in it is taken out of it.",
        message: "{count, plural, one {# person leaves it} other {# people leave it}}",
        values: { count },
      });
    }

    return count > 0 && count < people.length && !changed.has(teamId)
      ? t({
          description: "Under a team: how many of the people somebody picked are in it already.",
          message: "{count, number} of {total, number} in it",
          values: { count, total: people.length },
        })
      : undefined;
  };

  const toggle = (ids: readonly string[]) =>
    setChanged((before) => {
      const next = new Map(before);

      for (const { id } of listed) {
        const isPicked = ids.includes(id);

        // As it was for every one of them, there's nothing to save.
        if (isPicked !== isIn(id) && countIn(id) === (isPicked ? people.length : 0)) {
          next.delete(id);
        } else if (isPicked !== isIn(id)) {
          next.set(id, isPicked);
        }
      }

      return next;
    });

  const save = () =>
    change(
      () =>
        changeGroupPeopleAction(company, {
          groups: [...changed].map(([groupId, isAdded]) =>
            isAdded ? { add: personIds, groupId } : { groupId, remove: personIds },
          ),
        }),
      {
        onReady: () => {
          showSuccessToast(
            t({ description: "[item-status] People's teams were changed.", message: "Saved" }),
          );

          onSaved();
        },
      },
    );

  return (
    <SaveSheet
      busy={pending}
      description={t({
        description: "Under a list of teams with ticks: what being in a team, or leaving it, does.",
        message: "A team’s courses come with it. What somebody started stays theirs.",
      })}
      disabled={changed.size === 0}
      onClose={onClose}
      onSave={save}
      title={
        people.length === 1 && first
          ? t({
              description: "Title of a list of teams with a tick on each one somebody is in.",
              message: "{name}’s teams",
              values: { name: first.name },
            })
          : t({
              description: "Title of a list of teams to put several people in.",
              message: "{count, plural, one {Teams for # person} other {Teams for # people}}",
              values: { count: people.length },
            })
      }
    >
      {listed.length > 0 && (
        <CheckList
          choices={listed.map(({ id, name }) => ({
            description: describe(id),
            label: name,
            value: id,
          }))}
          label={t("Teams")}
          numberKeys={false}
          onChange={toggle}
          value={listed.filter(({ id }) => isIn(id)).map(({ id }) => id)}
        />
      )}
      <NewTeam
        company={company}
        onMade={(team) => {
          setMade((before) => [...before, team]);
          setChanged((before) => new Map(before).set(team.id, true));
        }}
      />
    </SaveSheet>
  );
}
