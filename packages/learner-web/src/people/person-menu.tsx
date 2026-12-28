"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import { BanIcon, FlagIcon, Share2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { BlockDialog } from "./block-dialog";
import { getPersonHref } from "./person-href";
import { ReportSheet, type ReportTarget } from "./report-sheet";

/** `project` for the page of one thing they made, which is what's shared and reported then. */
export function PersonMenu({
  isVisitor,
  name,
  project,
  username,
}: {
  isVisitor: boolean;
  name: string;
  project?: { id: string; title: string };
  username: string;
}) {
  const t = useExtracted();
  const share = useShareLink();
  const [opened, setOpened] = useState<"block" | "report" | null>(null);

  const target: ReportTarget = project
    ? { id: project.id, kind: "project", name: project.title, username }
    : { kind: "person", name, username };

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem
          onClick={() => {
            const path = project
              ? `${getPersonHref(username)}/projects/${project.id}`
              : getPersonHref(username);

            void share({
              title: project?.title ?? name,
              url: new URL(path, globalThis.location.origin).toString(),
            });
          }}
        >
          <Share2Icon aria-hidden="true" />
          {t("Share")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setOpened("report")}>
          <FlagIcon aria-hidden="true" />
          {t({
            description:
              "A button, as on a social network: denounces somebody's page for breaking the rules.",
            message: "Report",
          })}
        </DropdownMenuItem>
        {!isVisitor && !project && (
          <DropdownMenuItem onClick={() => setOpened("block")}>
            <BanIcon aria-hidden="true" />
            {t({
              description: "Keeps the reader and somebody else from seeing each other.",
              message: "Block",
            })}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {opened === "report" && <ReportSheet onClose={() => setOpened(null)} target={target} />}
      {opened === "block" && (
        <BlockDialog name={name} onClose={() => setOpened(null)} username={username} />
      )}
    </>
  );
}
