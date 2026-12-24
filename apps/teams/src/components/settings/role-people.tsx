"use client";

import { EmptyPlace } from "@/components/app/empty-place";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { changeGroupPeopleAction, changeRoleAction } from "@/lib/actions/company-actions";
import { useRoleWords } from "@/lib/role-words";
import { type RoleRow } from "@zoonk/core/teams/settings/roles";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { KeyRoundIcon, PlusIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useId, useState } from "react";

type Named = { id: string; name: string };
type Group = Named & { leads: Named[] };
type RolePerson = Named & { teams: Named[] };
type Given = Exclude<RoleRow, "learns">;

/** Giving and taking a role. Leading is a mark on a team, so it asks which one. */
function useRoleChange({
  company,
  groups,
  role,
}: {
  company: string;
  groups: Group[];
  role: Given;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const refusals = {
    lastOwner: t("A company always has an owner. Make somebody else one first."),
    ownersOnly: t("Only an owner can change who owns it."),
  };

  const setLeads = (groupId: string, leads: (before: string[]) => string[]) => {
    const before = groups.find(({ id }) => id === groupId)?.leads.map(({ id }) => id) ?? [];
    return changeGroupPeopleAction(company, { groups: [{ groupId, leads: leads(before) }] });
  };

  return {
    give: ({
      groupId,
      onReady,
      personId,
    }: {
      groupId: string;
      onReady: () => void;
      personId: string;
    }) => {
      if (role === "leads") {
        change(() => setLeads(groupId, (before) => [...new Set([...before, personId])]), {
          onReady,
          refusals,
        });
      } else {
        change(() => changeRoleAction(company, { personId, role }), { onReady, refusals });
      }
    },
    pending,
    take: ({ id: personId, teams }: RolePerson) => {
      const [team] = teams;

      if (role !== "leads") {
        change(() => changeRoleAction(company, { personId, role: "learns" }), { refusals });
      } else if (team) {
        change(() => setLeads(team.id, (before) => before.filter((id) => id !== personId)), {
          refusals,
        });
      }
    },
  };
}

function TakeRole({
  person,
  ...change
}: {
  company: string;
  groups: Group[];
  person: RolePerson;
  role: Given;
}) {
  const t = useExtracted();
  const { pending, take } = useRoleChange(change);

  return (
    <Button
      aria-label={t({
        description: "Takes a role away from somebody, who stays at the company.",
        message: "Remove {name}",
        values: { name: person.name },
      })}
      busy={pending}
      className="self-center"
      onClick={() => take(person)}
      variant="outline"
    >
      {t({
        description: "[company-content] Takes somebody off a list of people who may do something.",
        id: "removeCompanyContent",
        message: "Remove",
      })}
    </Button>
  );
}

function AddToRole({ company, groups, role }: { company: string; groups: Group[]; role: Given }) {
  const t = useExtracted();
  const id = useId();
  const words = useRoleWords();
  const { give, pending } = useRoleChange({ company, groups, role });
  const [open, setOpen] = useState(false);
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");

  return (
    <>
      <Button
        className="self-start"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setOpen(true)}
        variant="outline"
      >
        {t("Add somebody")}
      </Button>
      {open && (
        <PersonPicker
          busy={pending}
          company={company}
          onClose={() => setOpen(false)}
          onPick={({ id: personId }) => give({ groupId, onReady: () => setOpen(false), personId })}
          title={words[role].name}
        >
          {role === "leads" && (
            <Field>
              <FieldLabel htmlFor={id}>{t("Which team?")}</FieldLabel>
              <NativeSelect
                id={id}
                onChange={(event) => setGroupId(event.target.value)}
                value={groupId}
              >
                {groups.map((group) => (
                  <NativeSelectOption key={group.id} value={group.id}>
                    {group.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
        </PersonPicker>
      )}
    </>
  );
}

/** Who has one role, for whoever may give it and take it. */
export function RolePeople({
  company,
  groups,
  isOwner,
  people,
  role,
}: {
  company: string;
  groups: Group[];
  isOwner: boolean;
  people: RolePerson[];
  role: Given;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const canChange = role === "owns" ? isOwner : role !== "leads" || groups.length > 0;

  // Leading two teams is two rows, since each is given and taken by itself.
  const rows =
    role === "leads"
      ? people.flatMap((person) => person.teams.map((team) => ({ ...person, teams: [team] })))
      : people;

  return (
    <>
      {rows.length === 0 ? (
        <EmptyPlace
          icon={KeyRoundIcon}
          title={
            role === "leads" && groups.length === 0
              ? t("Make a team first, then say who leads it")
              : t("Nobody yet")
          }
        />
      ) : (
        <ListGroup>
          {rows.map((person) => (
            <ListRow key={`${person.id}-${person.teams[0]?.id ?? ""}`}>
              <ListRowLeading>
                <PersonAvatar person={person} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{person.name}</ListRowTitle>
                {person.teams.length > 0 && (
                  <ListRowDescription>
                    {format.list(person.teams.map(({ name }) => name))}
                  </ListRowDescription>
                )}
              </ListRowContent>
              {canChange && (
                <TakeRole company={company} groups={groups} person={person} role={role} />
              )}
            </ListRow>
          ))}
        </ListGroup>
      )}
      {canChange && <AddToRole company={company} groups={groups} role={role} />}
    </>
  );
}
