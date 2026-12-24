"use client";

import { cancelInvitationAction, requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { type getTeam } from "@zoonk/core/brands/team/invitations";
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
import { useTransition } from "react";
import { useProtectedAction } from "../use-protected-action";
import { ROLES, useRoleWords } from "./role-words";

type Team = Extract<Awaited<ReturnType<typeof getTeam>>, { status: "ready" }>;
type Member = Team["members"][number];

/** What an owner does with one person. Each opens zoonk.com to be approved, and says so by leaving. */
function MemberMenu({ member }: { member: Member }) {
  const t = useExtracted();
  const roles = useRoleWords();
  const { ask, pending } = useProtectedAction();
  const memberId = member.id;

  return (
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
          <DropdownMenuItem
            key={role}
            onClick={() =>
              ask(() =>
                requestProtectedAction({ input: { memberId, role }, kind: "changeMemberRole" }),
              )
            }
          >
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
        <DropdownMenuItem
          onClick={() =>
            ask(() => requestProtectedAction({ input: { memberId }, kind: "removeMember" }))
          }
          variant="destructive"
        >
          {t("Remove from team")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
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
      <PageSectionTitle>{t("Invited")}</PageSectionTitle>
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

  return (
    <>
      <ListGroup>
        {members.map((member) => (
          <ListRow className="items-center" key={member.id}>
            <ListRowLeading>
              <PersonAvatar person={member} size="default" />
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
            {canChange && <MemberMenu member={member} />}
          </ListRow>
        ))}
      </ListGroup>
      {invitations.length > 0 && <InvitationRows invitations={invitations} />}
    </>
  );
}
