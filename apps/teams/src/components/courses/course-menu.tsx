"use client";

import { MoreMenu } from "@/components/more-menu";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { changeTrainingAction, findColleaguesAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { DropdownMenuItem, DropdownMenuSwitchItem } from "@zoonk/ui/components/dropdown-menu";
import {
  ArchiveIcon,
  FileMinusIcon,
  ImageIcon,
  PencilIcon,
  PlusIcon,
  UserCheckIcon,
  UsersIcon,
  WandSparklesIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AskForChangeSheet, useAskLabel } from "./ask-for-change";
import { canChange } from "./can-change";
import { PartsSheet } from "./draft/add-part";
import { LeftOutSheet, useLeftOutLabel } from "./left-out-sheet";
import { PickPicture } from "./pick-picture";
import { type SeenTraining } from "./seen-training";
import { useTakeOff } from "./take-off";
import { useCourseRefusals } from "./use-refusals";

const MAX_TITLE = 80;

export function CourseMenu({
  company,
  parts,
  training,
}: {
  company: string;
  /** What adding to it or changing it takes, once people have it. Its draft has a card and a bar for these. */
  parts?: Omit<React.ComponentProps<typeof PartsSheet>, "company" | "onClose" | "training">;
  training: SeenTraining;
}) {
  const { id: trainingId, isOpen, isRequired, keeper, points, state, title } = training;
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending, save } = useChange();

  const [opened, setOpened] = useState<
    "change" | "keeper" | "leftOut" | "name" | "parts" | "picture" | null
  >(null);

  const close = () => setOpened(null);

  const askLabel = useAskLabel();
  const leftOutLabel = useLeftOutLabel();

  const takeOff = useTakeOff({
    back: getCompanyPath(company, "/courses"),
    company,
    course: { id: trainingId, title },
  });

  return (
    <>
      <MoreMenu busy={pending}>
        {parts && canChange(training) && (
          <DropdownMenuItem onClick={() => setOpened("change")}>
            <WandSparklesIcon aria-hidden="true" />
            {askLabel}
          </DropdownMenuItem>
        )}
        {parts && !isRequired && (
          <DropdownMenuItem onClick={() => setOpened("parts")}>
            <PlusIcon aria-hidden="true" />
            {t({
              description:
                "Title of a sheet that adds a lesson, a practice, a test or something to sign.",
              message: "Add to the course",
            })}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setOpened("name")}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        {!isRequired && (
          <DropdownMenuItem onClick={() => setOpened("picture")}>
            <ImageIcon aria-hidden="true" />
            {t({
              description: "Opens the pictures a course's cover can have.",
              message: "Change its picture",
            })}
          </DropdownMenuItem>
        )}
        {points.leftOut > 0 && (
          <DropdownMenuItem onClick={() => setOpened("leftOut")}>
            <FileMinusIcon aria-hidden="true" />
            {leftOutLabel}
          </DropdownMenuItem>
        )}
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
      {opened === "change" && parts && (
        <AskForChangeSheet
          company={company}
          cost={parts.cost}
          onClose={close}
          title={askLabel}
          trainingId={trainingId}
        />
      )}
      {opened === "parts" && parts && (
        <PartsSheet company={company} onClose={close} training={training} {...parts} />
      )}
      {opened === "leftOut" && (
        <LeftOutSheet company={company} onClose={close} trainingId={trainingId} />
      )}
      {opened === "picture" && (
        <PickPicture company={company} onClose={close} trainingId={trainingId} />
      )}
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
