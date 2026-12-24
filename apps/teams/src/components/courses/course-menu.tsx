"use client";

import { MoreMenu } from "@/components/more-menu";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { changeTrainingAction, findColleaguesAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { DropdownMenuItem, DropdownMenuSwitchItem } from "@zoonk/ui/components/dropdown-menu";
import { ArchiveIcon, PencilIcon, UserCheckIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { useTakeOff } from "./take-off";
import { useCourseRefusals } from "./use-refusals";

const MAX_TITLE = 80;

export function CourseMenu({
  company,
  training: { id: trainingId, isAsked, isOpen, keeper, state, title },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending, save } = useChange();
  const [opened, setOpened] = useState<"keeper" | "name" | null>(null);
  const close = () => setOpened(null);

  const takeOff = useTakeOff({
    back: getCompanyPath(company, "/courses"),
    company,
    course: { id: trainingId, isAsked, title },
  });

  return (
    <>
      <MoreMenu busy={pending}>
        <DropdownMenuItem onClick={() => setOpened("name")}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setOpened("keeper")}>
          <UserCheckIcon aria-hidden="true" />
          {keeper
            ? t({
                description: "Opens who makes sure a course stays true. {name} does now.",
                message: "{name} keeps it right",
                values: { name: keeper.name },
              })
            : t("Choose who keeps it right")}
        </DropdownMenuItem>
        {state === "ready" && (
          <DropdownMenuSwitchItem
            checked={isOpen}
            onCheckedChange={(checked) =>
              change(() => changeTrainingAction(company, { isOpen: checked, trainingId }), {
                refusals,
              })
            }
          >
            <UsersIcon aria-hidden="true" />
            {t({
              description: "A switch: anybody at the company may take a course nobody gave them.",
              message: "Anybody can take it",
            })}
          </DropdownMenuSwitchItem>
        )}
        <DropdownMenuItem onClick={takeOff.press}>
          <ArchiveIcon aria-hidden="true" />
          {takeOff.label}
        </DropdownMenuItem>
      </MoreMenu>
      {opened === "name" && (
        <EditTextDialog
          label={t({
            description: "[item-name] A field: what a course is called.",
            id: "itemName",
            message: "Name",
          })}
          maxLength={MAX_TITLE}
          onClose={close}
          onSave={(name) =>
            save(() => changeTrainingAction(company, { title: name, trainingId }), { refusals })
          }
          title={t("Rename")}
          value={title}
        />
      )}
      {opened === "keeper" && (
        <PersonPicker
          busy={pending}
          company={company}
          find={findColleaguesAction}
          onClose={close}
          onPick={({ id: keeperId }) =>
            change(() => changeTrainingAction(company, { keeperId, trainingId }), {
              onReady: close,
              refusals,
            })
          }
          title={t("Who keeps it right?")}
        />
      )}
      {takeOff.sheet}
    </>
  );
}
