"use client";

import { EmptyPlace } from "@/components/app/empty-place";
import { toFacePerson } from "@/components/look/to-face-person";
import { PersonPicker } from "@/components/people/person-picker";
import { TeamField } from "@/components/people/team-field";
import { useChange } from "@/components/use-change";
import { changeGroupPeopleAction, changeRoleAction } from "@/lib/actions/company-actions";
import { useRoleWords } from "@/lib/role-words";
import { type PersonLook } from "@zoonk/core/teams/people/person-look-contract";
import { type GivenRole } from "@zoonk/core/teams/settings/roles";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowPicture,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { Button } from "@zoonk/ui/components/button";
import { KeyRoundIcon, PlusIcon, XIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";

type Named = { id: string; name: string };
type Group = Named & { leads: Named[] };
type RolePerson = Named & { look: PersonLook; teams: Named[] };

/** Leading is a mark on a team, so it asks which one. */
function useRoleChange({
  company,
  groups,
  role,
}: {
  company: string;
  groups: Group[];
  role: GivenRole;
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
  role: GivenRole;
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
      edge="end"
      onClick={() => take(person)}
      size="icon-sm"
      variant="ghost"
    >
      <XIcon aria-hidden="true" />
    </Button>
  );
}

function AddToRole({
  company,
  groups,
  role,
}: {
  company: string;
  groups: Group[];
  role: GivenRole;
}) {
  const t = useExtracted();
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
          <p className="text-muted-foreground text-sm">{words[role].can}</p>
          {role === "leads" && (
            <TeamField
              label={t("Which team?")}
              onChange={setGroupId}
              teams={groups}
              value={groupId}
            />
          )}
        </PersonPicker>
      )}
    </>
  );
}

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
  role: GivenRole;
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
            <ListRow className="min-h-14" key={`${person.id}-${person.teams[0]?.id ?? ""}`}>
              <ListRowPicture>
                <PersonFace isNamed person={toFacePerson(person)} size="100cqw" />
              </ListRowPicture>
              <ListRowBody>
                <ListRowContent>
                  <ListRowTitle>{person.name}</ListRowTitle>
                </ListRowContent>
                {person.teams.length > 0 && (
                  <ListRowTrailing>
                    {format.list(person.teams.map(({ name }) => name))}
                  </ListRowTrailing>
                )}
              </ListRowBody>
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
