"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import {
  changeTrainingAction,
  findColleaguesAction,
  retireTrainingAction,
} from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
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
import { useCourseRefusals } from "./use-refusals";

const MAX_TITLE = 80;

/** Its name, who keeps it right, whether anybody may take it alone, and taking it off the list. */
export function CourseMenu({
  company,
  training: { id: trainingId, isOpen, keeper, state, title },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const [opened, setOpened] = useState<"keeper" | "name" | "retire" | null>(null);
  const close = () => setOpened(null);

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
          <DropdownMenuItem onClick={() => setOpened("retire")}>
            {t("Take it off the list")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {opened === "name" && (
        <EditTextDialog
          label={t("Name")}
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
      {opened === "retire" && (
        <ConfirmDialog
          action={t("Take it off")}
          busy={pending}
          description={t("Nobody new gets it. Whoever started can finish.")}
          onClose={close}
          onConfirm={() =>
            change(() => retireTrainingAction(company, { trainingId }), {
              onReady: () => router.push(getCompanyPath(company, "/courses")),
              refusals: {
                ...refusals,
                required: t("A law asks for this one. Turn it off in Required."),
              },
            })
          }
          title={t({
            description: "Asks before a course leaves a company's list. {title} is the course.",
            message: "Take {title} off the list?",
            values: { title },
          })}
        />
      )}
    </>
  );
}
