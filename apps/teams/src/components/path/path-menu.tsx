"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { changePathAction, dropPathAction, stopPathAction } from "@/lib/actions/path-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { PATHS_PATH } from "@/lib/month-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenPath, usePathRefusals } from "./row-words";

const MAX_TITLE = 80;

/** Its name, whoever stops getting it, and deleting one nobody was given. */
export function PathMenu({
  canGive,
  company,
  path: { givenTo, id: pathId, isGiven, title },
}: {
  canGive: boolean;
  company: string;
  path: SeenPath;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = usePathRefusals();
  const { change, pending } = useChange();
  const [opened, setOpened] = useState<"delete" | "name" | null>(null);

  const stops = [
    ...(givenTo.everyone
      ? [
          {
            from: { kind: "everyone" as const },
            key: "everyone",
            label: t({
              description: "In a menu: nobody new at the company gets this first month anymore.",
              message: "Stop for whoever joins",
            }),
          },
        ]
      : []),
    ...givenTo.groups.map(({ id: groupId, name }) => ({
      from: { groupId, kind: "group" as const },
      key: groupId,
      label: t({
        description:
          "In a menu: nobody new in a team gets this first month anymore. {name} is the team.",
        message: "Stop for whoever joins {name}",
        values: { name },
      }),
    })),
  ];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t("More")}
              busy={pending}
              edge="end"
              icon={<EllipsisIcon aria-hidden="true" />}
              size="icon-bar"
              variant="ghost"
            />
          }
        />
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onClick={() => setOpened("name")}>
            {t("Change its name")}
          </DropdownMenuItem>
          {canGive &&
            stops.map(({ from, key, label }) => (
              <DropdownMenuItem
                key={key}
                onClick={() =>
                  change(() => stopPathAction(company, { from, pathId }), { refusals })
                }
              >
                {label}
              </DropdownMenuItem>
            ))}
          {!isGiven && (
            <DropdownMenuItem onClick={() => setOpened("delete")} variant="destructive">
              {t("Delete")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {opened === "name" && (
        <EditTextDialog
          label={t("Name")}
          maxLength={MAX_TITLE}
          onClose={() => setOpened(null)}
          onSave={async (name) => {
            const saved = await changePathAction(company, {
              change: { kind: "title", title: name },
              pathId,
            });

            return saved.status === "ready";
          }}
          title={t("Change its name")}
          value={title}
        />
      )}
      {opened === "delete" && (
        <ConfirmDialog
          action={t("Delete")}
          busy={pending}
          onClose={() => setOpened(null)}
          onConfirm={() =>
            change(() => dropPathAction(company, { pathId }), {
              onReady: () => router.push(getCompanyPath(company, PATHS_PATH)),
              refusals,
            })
          }
          title={t({
            description: "Asks before a first month nobody was given is deleted.",
            message: "Delete {title}?",
            values: { title },
          })}
        />
      )}
    </>
  );
}
