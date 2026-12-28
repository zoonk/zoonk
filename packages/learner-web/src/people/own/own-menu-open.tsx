"use client";

import { type MenuPress, TaskHeaderMenu } from "@zoonk/learn/_components/task-header-menu";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ArrowUpDownIcon, EyeIcon, FileTextIcon, IdCardLanyardIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Link } from "../../i18n/navigation";
import { type Opened, useOpenSection } from "./opened";
import { useOwnPage } from "./own-page-context";
import { cvSheet, orderSheet, seenSheet, unpublishDialog } from "./own-sheets";

export type OwnMenuProps = { onOpen: (opened: Opened) => void };

/** The menu from its first press on, which opens it. */
export function OwnMenuOpen({ onOpen, opensWith }: OwnMenuProps & { opensWith: MenuPress }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const section = useOpenSection();
  const canSort = section !== null && page[section].length > 1;
  const isPublic = page.state === "public";

  cvSheet.useLoadAfterPage();
  orderSheet.useLoadAfterPage({ enabled: canSort });
  seenSheet.useLoadAfterPage({ enabled: isPublic });
  unpublishDialog.useLoadAfterPage({ enabled: isPublic });

  return (
    <TaskHeaderMenu opensWith={opensWith}>
      <DropdownMenuItem onClick={() => onOpen("cv")}>
        <FileTextIcon aria-hidden="true" />
        {t({
          description: "Fills somebody's page from their CV. A button.",
          message: "Add your CV",
        })}
      </DropdownMenuItem>
      {canSort && (
        <DropdownMenuItem onClick={() => onOpen("order")}>
          <ArrowUpDownIcon aria-hidden="true" />
          {t({
            description: "Over a list somebody puts in the order they want.",
            message: "Change the order",
          })}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem render={<Link href="/profile" />}>
        <IdCardLanyardIcon aria-hidden="true" />
        {t({
          description: "Opens the settings where somebody changes both.",
          message: "Name and username",
        })}
      </DropdownMenuItem>
      {isPublic && (
        <>
          <DropdownMenuItem onClick={() => onOpen("seen")}>
            <EyeIcon aria-hidden="true" />
            {t({
              description: "Opens, and is over, everything on somebody's own public page.",
              message: "What people see",
            })}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onOpen("unpublish")}>
            <LockIcon aria-hidden="true" />
            {t({
              description: "Takes somebody's own page back from others.",
              message: "Make it private",
            })}
          </DropdownMenuItem>
        </>
      )}
    </TaskHeaderMenu>
  );
}
