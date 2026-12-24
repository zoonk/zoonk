"use client";

import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { type Talks, planTalkAction } from "./talk-actions";
import { useTalkChange } from "./use-talk-change";

const MAX_STEP = 120;

/** What the team does next for one student and who has it, or that there's nothing to do. */
export function PlanSheet({
  onClose,
  onEnd,
  onNotice,
  onPlanned,
  onStale,
  people,
  talk,
}: {
  onClose: () => void;
  onEnd: () => void;
  /** Null where no law asks for a letter. */
  onNotice: (() => void) | null;
  onPlanned: (plan: Pick<TalkRow, "nextStep" | "owner">) => void;
  onStale: () => void;
  people: Talks["people"];
  talk: TalkRow;
}) {
  const t = useExtracted();
  const id = useId();
  const [step, setStep] = useState(talk.nextStep ?? "");
  const [ownerId, setOwnerId] = useState(talk.owner?.id ?? "");

  const { change, pending } = useTalkChange(onStale, {
    notTheirStudent: t("They don’t have this student anymore. Pick someone else."),
  });

  const choices = people.filter((person) => talk.ownerIds.includes(person.id));

  const ideas = [
    t({ description: "[suggestion] Something to do about a student.", message: "Call home" }),
    t({
      description: "[suggestion] Something to do about a student.",
      message: "Talk after class",
    }),
    t({
      description: "[suggestion] Something to do about a student.",
      message: "Practice in class",
    }),
    t({ description: "[suggestion] Something to do about a student.", message: "Meet the family" }),
  ];

  return (
    <FormSheet
      busy={pending}
      canSave={step.trim() !== "" && ownerId !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            planTalkAction({
              nextStep: step,
              ownerId,
              personId: talk.personId,
              replaces: talk.nextStep,
            }),
          {
            onDone: () =>
              onPlanned({
                nextStep: step.trim(),
                owner: choices.find((person) => person.id === ownerId) ?? null,
              }),
          },
        )
      }
      title={talk.name}
    >
      <div className="flex flex-col gap-3">
        <Field>
          <FieldLabel htmlFor={`${id}-step`}>
            {t({ description: "What a team does next about a student.", message: "Next step" })}
          </FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-step`}
            maxLength={MAX_STEP}
            onChange={(event) => setStep(event.target.value)}
            value={step}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {ideas.map((idea) => (
            <Button key={idea} onClick={() => setStep(idea)} size="sm" variant="outline">
              {idea}
            </Button>
          ))}
        </div>
      </div>
      <Field>
        <FieldLabel htmlFor={`${id}-owner`}>
          {t({ description: "Which adult does the next step about a student.", message: "Who" })}
        </FieldLabel>
        <NativeSelect
          id={`${id}-owner`}
          onChange={(event) => setOwnerId(event.target.value)}
          value={ownerId}
        >
          <NativeSelectOption value="" />
          {choices.map((person) => (
            <NativeSelectOption key={person.id} value={person.id}>
              {person.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onEnd} variant="ghost">
          {t({
            description: "Takes a student off the week's list, with nothing to do about them.",
            message: "Nothing to do",
          })}
        </Button>
        {onNotice && (
          <Button onClick={onNotice} variant="ghost">
            <FileTextIcon aria-hidden="true" data-icon="inline-start" />
            {t({
              description: "Prints the letter the law asks for about a student's absences.",
              message: "Print the notice",
            })}
          </Button>
        )}
      </div>
    </FormSheet>
  );
}
