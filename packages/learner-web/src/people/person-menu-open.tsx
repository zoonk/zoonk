"use client";

import { type MenuPress, TaskHeaderMenu } from "@zoonk/learn/_components/task-header-menu";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import { BanIcon, FlagIcon, Share2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { createOnDemandSheet } from "../components/on-demand-sheet";
import { getPersonHref } from "./person-href";
import { type ReportTarget } from "./report-sheet";

const blockDialog = createOnDemandSheet("block-dialog", () =>
  import("./block-dialog").then((mod) => mod.BlockDialog),
);

const reportSheet = createOnDemandSheet("report-sheet", () =>
  import("./report-sheet").then((mod) => mod.ReportSheet),
);

export type PersonMenuProps = {
  isVisitor: boolean;
  name: string;
  project?: { id: string; title: string };
  username: string;
};

/**
 * The menu from its first press on, which opens it. `project` for the page of one thing they made,
 * which is what's shared and reported then.
 */
export function PersonMenuOpen({
  isVisitor,
  name,
  opensWith,
  project,
  username,
}: PersonMenuProps & { opensWith: MenuPress }) {
  const t = useExtracted();
  const share = useShareLink();
  const [opened, setOpened] = useState<"block" | "report" | null>(null);

  const canBlock = !isVisitor && !project;
  reportSheet.useLoadAfterPage();
  blockDialog.useLoadAfterPage({ enabled: canBlock });

  const target: ReportTarget = project
    ? { id: project.id, kind: "project", name: project.title, username }
    : { kind: "person", name, username };

  return (
    <>
      <TaskHeaderMenu opensWith={opensWith}>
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
        {canBlock && (
          <DropdownMenuItem onClick={() => setOpened("block")}>
            <BanIcon aria-hidden="true" />
            {t({
              description: "Keeps the reader and somebody else from seeing each other.",
              message: "Block",
            })}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {opened === "report" && <reportSheet.Sheet onClose={() => setOpened(null)} target={target} />}
      {opened === "block" && (
        <blockDialog.Sheet name={name} onClose={() => setOpened(null)} username={username} />
      )}
    </>
  );
}
