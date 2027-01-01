"use client";

import { getNewMessagePath } from "@/lib/family-paths";
import { type PersonPart, getPersonPartPath } from "@/lib/person-paths";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header-menu";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import {
  ArrowLeftRightIcon,
  FolderLockIcon,
  LogOutIcon,
  MergeIcon,
  MessageCircleIcon,
  PencilIcon,
  SparklesIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { usePartNames } from "./use-part-names";

/** What an office does to a student's record twice a year. Each opens its own question. */
export function StudentMenu({
  classId,
  isPlaced,
  keepsPeople,
  parts,
  personId,
  writes,
}: {
  classId: string | undefined;
  isPlaced: boolean;
  keepsPeople: boolean;
  /** Which of the seldom ones are here. */
  parts: ReadonlySet<PersonPart>;
  personId: string;
  /** Somebody at home gets what this person writes. */
  writes: boolean;
}) {
  const t = useExtracted();
  const names = usePartNames();

  if (!keepsPeople && !writes) {
    return null;
  }

  const link = (part: PersonPart, ask?: string) => (
    <LearnLink href={getPersonPartPath({ ask, part, personId })} />
  );

  return (
    <TaskHeaderMenu>
      {writes && classId && (
        <DropdownMenuItem render={<LearnLink href={getNewMessagePath({ classId, personId })} />}>
          <MessageCircleIcon aria-hidden="true" />
          {t({
            description: "[button] Writes a message to one student's family.",
            message: "Write to their family",
          })}
        </DropdownMenuItem>
      )}
      {keepsPeople && (
        <>
          <DropdownMenuItem render={link("details")}>
            <PencilIcon aria-hidden="true" />
            {names.details}
          </DropdownMenuItem>
          <DropdownMenuItem render={link("class", "move")}>
            <ArrowLeftRightIcon aria-hidden="true" />
            {isPlaced ? t("Change class") : t("Put in a class")}
          </DropdownMenuItem>
          {isPlaced && (
            <DropdownMenuItem render={link("class", "leave")}>
              <LogOutIcon aria-hidden="true" />
              {t({
                description: "Records that a student is leaving the school, with their last day.",
                message: "Leaving the school",
              })}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {parts.has("records") && (
            <DropdownMenuItem render={link("records")}>
              <FolderLockIcon aria-hidden="true" />
              {names.records}
            </DropdownMenuItem>
          )}
          {parts.has("ai") && (
            <DropdownMenuItem render={link("ai")}>
              <SparklesIcon aria-hidden="true" />
              {names.ai}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={link("twin")}>
            <MergeIcon aria-hidden="true" />
            {names.twin}
          </DropdownMenuItem>
        </>
      )}
    </TaskHeaderMenu>
  );
}
