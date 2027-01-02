"use client";

import { cancelInvitationAction } from "@/lib/dashboard/settings-actions";
import { type BrandActionInput } from "@zoonk/core/brands/approvals/brand-actions";
import { type getTeam } from "@zoonk/core/brands/team/invitations";
import { type BrandRole } from "@zoonk/core/brands/team/roles";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { ConfirmDialog } from "@zoonk/learner-web/components/confirm-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { safeAsync } from "@zoonk/utils/error";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useBrandAction } from "../use-brand-action";
import { ROLES, useRoleWords } from "./role-words";

type Team = Extract<Awaited<ReturnType<typeof getTeam>>, { status: "ready" }>;
type Member = Team["members"][number];

function toRoleChange({ id: memberId, role: held }: Member, role: BrandRole): BrandActionInput {
  if (role === "owner") {
    return { input: { memberId }, kind: "makeOwner" };
  }

  return role === "member" || held === "owner"
    ? { input: { memberId, role }, kind: "lowerMemberRole" }
    : { input: { memberId }, kind: "makeAdmin" };
}

/** What an owner does with one person. Giving them a higher role opens zoonk.com for a passkey. */
function MemberMenu({ member }: { member: Member }) {
  const t = useExtracted();
  const roles = useRoleWords();
  const { pending, run } = useBrandAction();
  const [removing, setRemoving] = useState(false);
  const memberId = member.id;

  const removal = member.isYou
    ? {
        action: t("Leave team"),
        meaning: t("You lose access to this dashboard right away."),
        title: t("Leave the team?"),
      }
    : {
        action: t("Remove from team"),
        meaning: t({
          description: "Under “Remove Ana from the team?”. One person, whose gender we don't know.",
          message: "They lose access to your dashboard right away.",
        }),
        title: t("Remove {name} from the team?", { name: member.name }),
      };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description:
                  "[team-member] Names the menu that changes a teammate's role or takes them off the team. {name} is a person.",
                message: "Change {name}",
                values: { name: member.name },
              })}
              busy={pending}
              edge="end"
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {ROLES.filter((role) => role !== member.role).map((role) => (
            <DropdownMenuItem key={role} onClick={() => run(toRoleChange(member, role))}>
              <span className="flex flex-col">
                {t({
                  description: "[appoint] Gives a person on the team another role, such as admin.",
                  message: "Make {role}",
                  values: { role: roles[role].name },
                })}
                <span className="text-muted-foreground text-xs">{roles[role].can}</span>
              </span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setRemoving(true)} variant="destructive">
            {removal.action}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        busy={pending}
        confirm={removal.action}
        description={removal.meaning}
        onConfirm={() =>
          run({ input: { memberId }, kind: "removeMember" }, { onDone: () => setRemoving(false) })
        }
        onOpenChange={setRemoving}
        open={removing}
        title={removal.title}
        variant="destructive"
      />
    </>
  );
}

function CancelInvitation({ email, id }: { email: string; id: string }) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      aria-label={t("Cancel the invitation to {email}", { email })}
      busy={pending}
      onClick={() =>
        startTransition(async () => {
          const { data } = await safeAsync(() => cancelInvitationAction(id));

          if (data?.status !== "canceled") {
            onFailed();
          }
        })
      }
      size="sm"
      variant="outline"
    >
      {t("Cancel")}
    </Button>
  );
}

function InvitationRows({ invitations }: Pick<Team, "invitations">) {
  const t = useExtracted();
  const roles = useRoleWords();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "[invited-people] Title over the people a company invited, who aren't in yet.",
          message: "Invited",
        })}
      </PageSectionTitle>
      <ListGroup>
        {invitations.map(({ email, id, role }) => (
          <ListRow className="items-center" key={email}>
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">{email}</ListRowTitle>
              <ListRowDescription>{roles[role].name}</ListRowDescription>
            </ListRowContent>
            {id && <CancelInvitation email={email} id={id} />}
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

export function TeamList({ canChange, invitations, members }: Omit<Team, "status">) {
  const t = useExtracted();
  const roles = useRoleWords();
  const owners = members.filter((member) => member.role === "owner");

  // A team keeps an owner, so its only one can't leave or take a lower role.
  const canChangeMember = (member: Member) =>
    canChange && (member.role !== "owner" || owners.length > 1);

  return (
    <>
      <ListGroup>
        {members.map((member) => (
          <ListRow className="items-center" key={member.id}>
            <ListRowLeading>
              <PersonAvatar person={member} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>
                {member.isYou ? t("{name} (you)", { name: member.name }) : member.name}
              </ListRowTitle>
              {member.email !== member.name && (
                <ListRowDescription className="wrap-anywhere">{member.email}</ListRowDescription>
              )}
            </ListRowContent>
            <ListRowTrailing className="font-sans">{roles[member.role].name}</ListRowTrailing>
            {canChangeMember(member) && <MemberMenu member={member} />}
          </ListRow>
        ))}
      </ListGroup>
      {invitations.length > 0 && <InvitationRows invitations={invitations} />}
    </>
  );
}
