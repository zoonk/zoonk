"use client";
import { Button } from "@zoonk/ui/components/button";
import { type GoalPurpose, readGoalPurpose } from "@zoonk/utils/goal-purpose";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChoicePicker } from "../../_components/choice-picker";
import { type Choice, SettingChoiceList } from "../choice-list";
import { type UnderstoodRow } from "./use-understood-rows";

function usePurposeChoices() {
  const t = useExtracted();

  return [
    {
      description: t("I want a quick look at the big ideas"),
      label: t("Get an overview"),
      value: "overview",
    },
    {
      description: t("I want to go deeper, one level at a time"),
      label: t("Understand it well"),
      value: "deep",
    },
    { label: t("Use it at work"), value: "work" },
    {
      description: t("I want to learn what I need for a new role and build a portfolio"),
      label: t("Change careers"),
      value: "careerChange",
    },
    {
      description: t("I want to get back to the level I had"),
      label: t("Refresh what I studied"),
      value: "refresh",
    },
    { label: t("Prepare for an interview"), value: "interview" },
    { label: t("Enter a competition"), value: "competition" },
    { label: t("Teach others"), value: "teaching" },
  ] satisfies Choice<GoalPurpose>[];
}

export function usePurposeRow() {
  const choices = usePurposeChoices();
  const t = useExtracted();

  return function purposeRow({
    breadth,
    value,
  }: {
    breadth?: string;
    value: unknown;
  }): UnderstoodRow | null {
    const purpose = readGoalPurpose(value);

    if (!purpose && breadth !== "field") {
      return null;
    }

    return {
      editable: { key: "purpose", kind: "purpose" },
      id: "purpose",
      label: t({
        description: "[purpose] What the learner's goal is for, such as a new career.",
        message: "For",
      }),
      purpose,
      value: choices.find((choice) => choice.value === purpose)?.label ?? t("Choose"),
    };
  };
}
export function PurposePicker({
  label,
  onSave,
  value,
}: {
  label: string;
  onSave: (value: string) => Promise<boolean>;
  value: GoalPurpose | null;
}) {
  const t = useExtracted();
  const choices = usePurposeChoices();

  const title = t({
    description: "Asks what the learner hopes to get out of learning this subject.",
    message: "What do you want from it?",
  });

  return (
    <ChoicePicker<GoalPurpose>
      current={value}
      title={title}
      onPick={onSave}
      trigger={
        <Button
          aria-label={t("Edit {field}", { field: label })}
          className="text-muted-foreground -my-2 shrink-0"
          edge="end"
          size="icon"
          variant="ghost"
        />
      }
      renderChoices={({ pending, pick }) => (
        <SettingChoiceList
          choices={choices}
          label={title}
          onPick={pick}
          pending={pending}
          value={value}
        />
      )}
    >
      <ChevronDownIcon aria-hidden="true" />
    </ChoicePicker>
  );
}
