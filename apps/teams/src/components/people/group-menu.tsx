"use client";

import { MoreMenu } from "@/components/more-menu";
import { renameGroupAction } from "@/lib/actions/company-actions";
import { getProofPath } from "@/lib/shown-proof";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { DownloadIcon, LinkIcon, PencilIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GroupPeople } from "./group-people";
import { LinkSheet } from "./link-sheet";
import { MAX_TEAM_NAME } from "./new-team";

type Group = { id: string; name: string };

/** Whoever leads a team brings people into it by a link. The rest is for whoever runs the company. */
export function GroupMenu({
  company,
  group,
  runs,
}: {
  company: string;
  group: Group;
  runs: boolean;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState<"link" | "name" | "people" | null>(null);

  return (
    <>
      <MoreMenu
        label={t({
          description: "Names a menu about one team of a company.",
          message: "More about {name}",
          values: { name: group.name },
        })}
      >
        <DropdownMenuItem onClick={() => setOpen("link")}>
          <LinkIcon aria-hidden="true" />
          {t({
            description: "Makes a link that brings people into a company, for a group chat.",
            message: "Send a link",
          })}
        </DropdownMenuItem>
        {runs && (
          <>
            <DropdownMenuItem onClick={() => setOpen("people")}>
              <UsersIcon aria-hidden="true" />
              {t({
                description: "Menu item: opens who's in a team, to add people or take them out.",
                message: "Who’s in it",
              })}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setOpen("name")}>
              <PencilIcon aria-hidden="true" />
              {t({ description: "Menu item: changes a team's name.", message: "Rename" })}
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<LearnLink href={getProofPath(company, { groupId: group.id })} />}
            >
              <DownloadIcon aria-hidden="true" />
              {t({
                description:
                  "Row that opens what a company hands to a government inspector who asks for proof of training.",
                message: "Proof for an inspector",
              })}
            </DropdownMenuItem>
          </>
        )}
      </MoreMenu>
      {open === "link" && (
        <LinkSheet
          company={company}
          groupId={group.id}
          offer={null}
          onClose={() => setOpen(null)}
        />
      )}
      {open === "people" && (
        <GroupPeople company={company} group={group} onClose={() => setOpen(null)} />
      )}
      {open === "name" && (
        <EditTextDialog
          label={t("Team name")}
          maxLength={MAX_TEAM_NAME}
          onClose={() => setOpen(null)}
          onSave={async (name) => {
            const renamed = await renameGroupAction(company, { groupId: group.id, name });

            if (renamed.status === "refused") {
              showErrorToast(t("You have a team with that name."));
              return false;
            }

            if (renamed.status !== "ready") {
              throw new Error(`Couldn't rename a team: ${renamed.status}`);
            }

            return true;
          }}
          title={t({ description: "Menu item: changes a team's name.", message: "Rename" })}
          value={group.name}
        />
      )}
    </>
  );
}
