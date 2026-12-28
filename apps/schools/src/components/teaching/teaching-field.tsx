"use client";

import { PickChips } from "@/components/classes/pick-chips";
import { useLocalName } from "@/components/setup/use-local-name";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  EVERY_SUBJECT,
  type TeachingGroup,
  addGroup,
  listClassesOf,
  pickOnlyClass,
} from "./teaching-groups";

/** Names come as their own place writes them. */
const NO_OTHERS: readonly string[] = [];

type Subject = { key: string; name: string };

function useSubjects(choices: readonly TeachingChoice[]): Subject[] {
  const toName = useLocalName(NO_OTHERS);

  return [
    ...new Map(
      choices.flatMap(({ subjects }) => subjects.map(({ key, name }) => [key, toName(name)])),
    ),
  ].map(([key, name]) => ({ key, name }));
}

/** One subject and its classes, each with whoever has it there now. */
function Group({
  choices,
  group,
  isLone,
  onChange,
  onRemove,
  subjects,
}: {
  choices: readonly TeachingChoice[];
  group: TeachingGroup;
  isLone: boolean;
  onChange: (group: TeachingGroup) => void;
  onRemove: () => void;
  subjects: readonly Subject[];
}) {
  const t = useExtracted();
  const id = useId();
  const { classIds, subject } = group;
  const classes = subject ? listClassesOf(choices, subject) : [];

  const toTeacher = ({ subjects: own, teacher }: TeachingChoice) =>
    subject === EVERY_SUBJECT ? teacher : own.find(({ key }) => key === subject)?.teacher;

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor={id}>
          {t({ description: "What a teacher teaches, over a list.", message: "Subject" })}
        </FieldLabel>
        <div className="flex gap-2">
          <NativeSelect
            className="flex-1"
            id={id}
            onChange={({ target }) =>
              onChange({
                ...group,
                classIds: pickOnlyClass(choices, target.value),
                subject: target.value,
              })
            }
            value={subject}
          >
            <NativeSelectOption disabled value="">
              {t({ description: "In a list with nothing picked yet.", message: "Pick one" })}
            </NativeSelectOption>
            <NativeSelectOption value={EVERY_SUBJECT}>
              {t({
                description: "[option] One teacher has a whole class, as in the first grades.",
                message: "All subjects",
              })}
            </NativeSelectOption>
            {subjects.map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {!isLone && (
            <Button
              aria-label={t("Remove this subject")}
              onClick={onRemove}
              size="icon-lg"
              type="button"
              variant="ghost"
            >
              <XIcon aria-hidden="true" />
            </Button>
          )}
        </div>
      </Field>
      {classes.length > 0 && (
        <PickChips
          label={t({ description: "The groups of students a school teaches.", message: "Classes" })}
          onChange={(next) => onChange({ ...group, classIds: next })}
          options={classes.map((one) => ({
            detail: toTeacher(one) ?? undefined,
            key: one.id,
            name: one.name,
          }))}
          picked={classIds}
        />
      )}
    </div>
  );
}

/** What somebody teaches, one subject at a time: most have one, in several classes. */
export function TeachingField({
  choices,
  groups,
  onChange,
}: {
  choices: readonly TeachingChoice[];
  groups: readonly TeachingGroup[];
  onChange: (groups: TeachingGroup[]) => void;
}) {
  const t = useExtracted();
  const subjects = useSubjects(choices);
  const taken = new Set(groups.map(({ subject }) => subject));
  const isPicked = groups.every(({ classIds }) => classIds.length > 0);

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group, index) => (
        <Group
          choices={choices}
          group={group}
          isLone={groups.length === 1}
          key={group.id}
          onChange={(next) => onChange(groups.map((one, at) => (at === index ? next : one)))}
          onRemove={() => onChange(groups.filter((_, at) => at !== index))}
          subjects={subjects.filter(({ key }) => key === group.subject || !taken.has(key))}
        />
      ))}
      {isPicked && subjects.length > 1 && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange([...groups, addGroup()])}
          type="button"
          variant="ghost"
        >
          {t("Add another subject")}
        </Button>
      )}
    </div>
  );
}
