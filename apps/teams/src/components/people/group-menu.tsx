"use client";

import { renameGroupAction } from "@/lib/actions/company-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { EllipsisIcon, PencilIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GroupPeople } from "./group-people";
import { MAX_TEAM_NAME } from "./new-team";

type Group = { id: string; name: string };

/** What whoever runs the company does about a team itself. */
export function GroupMenu({ company, group }: { company: string; group: Group }) {
  const t = useExtracted();
  const [open, setOpen] = useState<"name" | "people" | null>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description: "Names a menu about one team of a company.",
                message: "More about {name}",
                values: { name: group.name },
              })}
              edge="end"
              size="icon-bar"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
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
        </DropdownMenuContent>
      </DropdownMenu>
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

/** Where a team with nobody in it starts. */
export function FirstPeople({ company, group }: { company: string; group: Group }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        className="self-start"
        icon={<UserPlusIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size="lg"
      >
        {t("Add people")}
      </Button>
      {isOpen && <GroupPeople company={company} group={group} onClose={() => setIsOpen(false)} />}
    </>
  );
}
