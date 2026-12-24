"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { changeTrainingAction, findColleaguesAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSwitchItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { useTakeOff } from "./take-off";
import { useCourseRefusals } from "./use-refusals";

const MAX_TITLE = 80;

/** Its name, who keeps it right, whether anybody may take it alone, and taking it off the list. */
export function CourseMenu({
  company,
  training: { id: trainingId, isAsked, isOpen, keeper, state, title },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const [opened, setOpened] = useState<"keeper" | "name" | null>(null);
  const close = () => setOpened(null);

  const takeOff = useTakeOff({
    back: getCompanyPath(company, "/courses"),
    company,
    course: { id: trainingId, isAsked, title },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description:
                  "[other-options] A menu or section of other options and links, like an app’s “More” menu.",
                message: "More",
              })}
              busy={pending}
              edge="end"
              icon={<EllipsisIcon aria-hidden="true" />}
              size="icon-bar"
              variant="ghost"
            />
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setOpened("name")}>
            {t("Change its name")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setOpened("keeper")}>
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
              {t({
                description: "A switch: anybody at the company may take a course nobody gave them.",
                message: "Anybody can take it",
              })}
            </DropdownMenuSwitchItem>
          )}
          <DropdownMenuItem onClick={takeOff.press}>{takeOff.label}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {opened === "name" && (
        <EditTextDialog
          label={t({
            description: "[item-name] A field: what a course is called.",
            id: "itemName",
            message: "Name",
          })}
          maxLength={MAX_TITLE}
          onClose={close}
          onSave={async (name) => {
            const saved = await changeTrainingAction(company, { title: name, trainingId });
            return saved.status === "ready";
          }}
          title={t("Change its name")}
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
