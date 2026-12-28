"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ArrowUpDownIcon, EyeIcon, FileTextIcon, IdCardLanyardIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSelectedLayoutSegments } from "next/navigation";
import { Link } from "../../i18n/navigation";
import { useOwnPage } from "./own-page-context";
import { type SortedSection } from "./page-edits";

/** What can open over the page, one at a time. */
export type Opened =
  | "cv"
  | "details"
  | "order"
  | "photo"
  | "publish"
  | "seen"
  | "share"
  | "unpublish"
  | "work";

const SORTED: readonly SortedSection[] = ["interests", "projects", "skills"];

/** The open tab, when its list has an order of the owner's. */
export function useOpenSection(): SortedSection | null {
  const segments = useSelectedLayoutSegments();
  return SORTED.find((section) => segments.includes(section)) ?? null;
}

export function OwnMenu({ onOpen }: { onOpen: (opened: Opened) => void }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const section = useOpenSection();

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem onClick={() => onOpen("cv")}>
        <FileTextIcon aria-hidden="true" />
        {t({
          description: "Fills somebody's page from their CV. A button.",
          message: "Add your CV",
        })}
      </DropdownMenuItem>
      {section && page[section].length > 1 && (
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
      {page.state === "public" && (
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
