"use client";

import {
  TOOL_SYSTEMS,
  type ToolChoice,
  type ToolSystem,
} from "@zoonk/core/plans/plan-tools-contract";
import { type PlanToolView } from "@zoonk/core/plans/plan-view-contract";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { EnterButton } from "../_components/enter-button";
import { SheetHeader } from "../_components/sheet-header";
import { WritingWait } from "../generation/writing-wait";
import { type Choice, ChoiceList } from "../onboarding/choice-list";
import { useSystemName } from "./use-system-name";
import { useToolChoice } from "./use-tool-choice";

function useToolChoices(): Choice<ToolChoice>[] {
  const t = useExtracted();

  return [
    { description: t("You'll practice on your own device."), label: t("I have it"), value: "have" },
    {
      description: t("A short lesson shows how, right before you need it."),
      label: t("I'll set it up"),
      value: "setup",
    },
    {
      description: t("You'll practice with examples instead."),
      label: t("I won't use it"),
      value: "none",
    },
  ];
}

function SystemPicker({
  onChange,
  value,
}: {
  onChange: (system: ToolSystem) => void;
  value: ToolSystem | null;
}) {
  const t = useExtracted();
  const systemName = useSystemName();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("Your device")}</legend>
      <div className="flex flex-wrap gap-2">
        {TOOL_SYSTEMS.map((system) => (
          <Toggle
            className="h-control rounded-lg px-(--control-pad)"
            key={system}
            onPressedChange={() => onChange(system)}
            pressed={value === system}
            variant="outline"
          >
            {systemName(system)}
          </Toggle>
        ))}
      </div>
    </fieldset>
  );
}

/** Keyed by the tool, so each opening starts from the learner's current answer. */
function ToolChoiceForm({ onClose, tool }: { onClose: () => void; tool: PlanToolView }) {
  const t = useExtracted();
  const choices = useToolChoices();
  const [choice, setChoice] = useState<ToolChoice | null>(tool.choice);
  const [system, setSystem] = useState<ToolSystem | null>(tool.system);
  const { choose, isPending, writing } = useToolChoice();
  const needsSystem = choice === "setup" && system === null;
  const canSave = Boolean(choice) && !needsSystem;
  const formId = useId();

  const save = () => {
    if (choice && !needsSystem) {
      choose({ choice, system: choice === "setup" ? system : null, tools: [tool.name] }, onClose);
    }
  };

  if (writing) {
    return (
      <DrawerContent>
        <WritingWait
          hint={t("Your plan updates as soon as it's ready.")}
          kind="setupLesson"
          writing={writing}
        />
      </DrawerContent>
    );
  }

  return (
    <>
      <DrawerContent>
        <form
          className="flex flex-col gap-5"
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <ChoiceList
            choices={choices}
            label={t("Do you have it?")}
            onChange={setChoice}
            value={choice}
          />

          {choice === "setup" && <SystemPicker onChange={setSystem} value={system} />}
        </form>
      </DrawerContent>

      <DrawerFooter>
        <Button onClick={onClose} size="lg" type="button" variant="outline">
          {t("Cancel")}
        </Button>
        <EnterButton busy={isPending} disabled={!canSave} form={formId} size="lg" type="submit">
          {t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

export function PlanToolSheet({
  onClose,
  tool,
}: {
  onClose: () => void;
  tool: PlanToolView | null;
}) {
  const t = useExtracted();

  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={tool !== null}
    >
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{tool?.name}</DrawerTitle>
          <DrawerDescription>{t("Do you have it?")}</DrawerDescription>
        </SheetHeader>

        {tool && <ToolChoiceForm key={tool.name} onClose={onClose} tool={tool} />}
      </DrawerPopup>
    </Drawer>
  );
}
