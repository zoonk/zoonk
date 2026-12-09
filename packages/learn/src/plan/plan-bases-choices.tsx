"use client";

import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import { SlidersHorizontalIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { ChoiceRows } from "../_components/choice-rows";
import { Disclosure } from "../_components/disclosure";
import { ListGroup, ListRowIcon } from "../_components/list-group";
import { SelectRow } from "../_components/select-row";
import { FactSegments } from "../_components/task-meta";
import {
  type BaseChoice,
  type PlanBase,
  countBaseLessons,
  useLessonCount,
} from "./use-bases-texts";

const BASE_CHOICES = ["deep", "essential", "quick", "skip"] as const satisfies BaseChoice[];

const MIXED = "mixed";

function useChoiceName() {
  const t = useExtracted();

  const names: Record<BaseChoice, string> = {
    deep: t({
      description: "Choice to study a prerequisite with all its lessons.",
      message: "Every lesson",
    }),
    essential: t({
      description: "Choice to study only the first, most important lessons of a prerequisite.",
      message: "First lessons only",
    }),
    quick: t({
      description: "Choice to study a prerequisite as one short lesson.",
      message: "One short lesson each",
    }),
    skip: t("Skip"),
  };

  return (choice: BaseChoice) => names[choice];
}

export function chooseFor(item: PlanBase, choice: BaseChoice, current: BaseChoice): BaseChoice {
  return item.choices.includes(choice) ? choice : current;
}

function listOpenChoices(items: readonly PlanBase[]): BaseChoice[] {
  return BASE_CHOICES.filter((choice) => items.some((item) => item.choices.includes(choice)));
}

export function listOpen(items: readonly PlanBase[]): readonly PlanBase[] {
  const open = items.filter((item) => !item.studied);
  return open.length > 0 ? open : items;
}

export function getSharedChoice(
  items: readonly PlanBase[],
  choiceOf: (base: PlanBase) => BaseChoice,
): BaseChoice | null {
  const choices = new Set(items.map((item) => choiceOf(item)));
  const [only] = choices;
  return choices.size === 1 && only ? only : null;
}

export function AllBasesChoice({
  items,
  onChoose,
  readOnly,
  recommended,
  value,
}: {
  items: readonly PlanBase[];
  onChoose: (choice: BaseChoice) => void;
  readOnly: boolean;
  recommended: BaseChoice | null;
  value: BaseChoice | null;
}) {
  const t = useExtracted();
  const choiceName = useChoiceName();
  const lessonCount = useLessonCount();

  const recommendedMark = t("Recommended");

  const choices = listOpenChoices(items).map((choice) => ({
    label: choiceName(choice),
    mark: choice === recommended ? recommendedMark : undefined,
    trailing:
      choice === "skip"
        ? undefined
        : lessonCount(countBaseLessons(items, (item) => chooseFor(item, choice, item.choice))),
    value: choice,
  }));

  return (
    <ChoiceRows
      choices={choices}
      label={t("All prerequisites")}
      markRoom={recommendedMark}
      onChange={onChoose}
      readOnly={readOnly}
      stackOnPhone={false}
      value={value}
    />
  );
}

function SubjectChoice({
  area,
  choiceOf,
  items,
  onChoose,
  readOnly,
}: {
  area: string;
  choiceOf: (base: PlanBase) => BaseChoice;
  items: readonly PlanBase[];
  onChoose: (skillIds: string[], choice: BaseChoice) => void;
  readOnly: boolean;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const choiceName = useChoiceName();
  const lessonCount = useLessonCount();
  const value = getSharedChoice(listOpen(items), choiceOf);
  const lessons = countBaseLessons(items, choiceOf);
  const studied = items.every((item) => item.studied);

  const names = format.list(
    items.map((item) => (item.studied ? t("{name} (studied)", { name: item.name }) : item.name)),
    { type: "conjunction" },
  );

  const options = listOpenChoices(items);
  const shown = value && !options.includes(value) ? [value, ...options] : options;

  const label = (choice: BaseChoice) =>
    studied && choice === "essential"
      ? t({
          description: "[prerequisite-status] A prerequisite the learner has already studied.",
          id: "studiedPrerequisite",
          message: "Studied",
        })
      : choiceName(choice);

  return (
    <SelectRow
      description={<FactSegments facts={lessons > 0 ? [names, lessonCount(lessons)] : [names]} />}
      label={area}
      onChange={(picked) => {
        const choice = BASE_CHOICES.find((option) => option === picked);

        if (choice) {
          onChoose(
            items.map((item) => item.skillId),
            choice,
          );
        }
      }}
      pending={readOnly}
      shown={value === null ? t("Mixed") : label(value)}
      value={value ?? MIXED}
    >
      {value === null && (
        <NativeSelectOption disabled value={MIXED}>
          {t("Mixed")}
        </NativeSelectOption>
      )}
      {shown.map((choice) => (
        <NativeSelectOption key={choice} value={choice}>
          {label(choice)}
        </NativeSelectOption>
      ))}
    </SelectRow>
  );
}

export function BasesBySubject({
  areas,
  choiceOf,
  defaultOpen,
  onChoose,
  readOnly,
}: {
  areas: readonly (readonly [string, readonly PlanBase[]])[];
  choiceOf: (base: PlanBase) => BaseChoice;
  defaultOpen: boolean;
  onChoose: (skillIds: string[], choice: BaseChoice) => void;
  readOnly: boolean;
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      <Disclosure
        defaultOpen={defaultOpen}
        icon={
          <ListRowIcon>
            <SlidersHorizontalIcon />
          </ListRowIcon>
        }
        title={t("Choose by subject")}
      >
        <ListGroup>
          {areas.map(([area, items]) => (
            <SubjectChoice
              area={area}
              choiceOf={choiceOf}
              items={items}
              key={area}
              onChoose={onChoose}
              readOnly={readOnly}
            />
          ))}
        </ListGroup>
      </Disclosure>
    </ListGroup>
  );
}
