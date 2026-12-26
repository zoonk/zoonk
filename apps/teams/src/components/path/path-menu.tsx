"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { MoreMenu } from "@/components/more-menu";
import { useChange } from "@/components/use-change";
import { changePathAction, dropPathAction, stopPathAction } from "@/lib/actions/path-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { PATHS_PATH } from "@/lib/month-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { PencilIcon, Trash2Icon, UndoIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useGiveMonth } from "./open-give-month";
import { type SeenPath, usePathRefusals } from "./row-words";

const MAX_TITLE = 80;

export function PathMenu({
  canGive,
  company,
  path: { givenTo, id: pathId, isGiven, title, today },
}: {
  canGive: boolean;
  company: string;
  path: SeenPath;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = usePathRefusals();
  const { change, pending, save } = useChange();
  const giveMonth = useGiveMonth({ company, path: { id: pathId, title }, today });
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
      <MoreMenu busy={pending}>
        <DropdownMenuItem onClick={() => setOpened("name")}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        {canGive && stops.length > 0 && (
          <DropdownMenuItem onClick={giveMonth.open}>
            <UserPlusIcon aria-hidden="true" />
            {giveMonth.label}
          </DropdownMenuItem>
        )}
        {canGive &&
          stops.map(({ from, key, label }) => (
            <DropdownMenuItem
              key={key}
              onClick={() => change(() => stopPathAction(company, { from, pathId }), { refusals })}
            >
              <UndoIcon aria-hidden="true" />
              {label}
            </DropdownMenuItem>
          ))}
        {!isGiven && (
          <DropdownMenuItem onClick={() => setOpened("delete")} variant="destructive">
            <Trash2Icon aria-hidden="true" />
            {t("Delete")}
          </DropdownMenuItem>
        )}
      </MoreMenu>
      {giveMonth.sheet}
      {opened === "name" && (
        <EditTextDialog
          label={t({
            description:
              "[item-name] A field: what the plan of a new person's first month is called.",
            id: "itemName",
            message: "Name",
          })}
          maxLength={MAX_TITLE}
          onClose={() => setOpened(null)}
          onSave={(name) =>
            save(
              () => changePathAction(company, { change: { kind: "title", title: name }, pathId }),
              { refusals },
            )
          }
          title={t("Rename")}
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
