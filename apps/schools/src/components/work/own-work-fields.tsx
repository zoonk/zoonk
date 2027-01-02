"use client";

import { type WritingTaskContent } from "@zoonk/core/schools/library/writing-task-content";
import { FILE_ANSWERS, type FileAnswer } from "@zoonk/core/schools/work/file-answers";
import { type RubricPoint } from "@zoonk/core/schools/writing/rubric-point";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { Choices } from "../app/choices";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";
import { type TextKind } from "../writing/use-kind-names";

const MAX_TITLE = 120;

/** What a teacher asks for in their own words. */
export type OwnWork = {
  accepts: FileAnswer[];
  make: "file" | "writing";
  prompt: string;
  /** What a text is read for. Empty when it's read as it is. */
  rubric: RubricPoint[];
  textKind: TextKind;
  /** What a class reads before it starts. */
  texts: WritingTaskContent["texts"];
  /** Empty while it goes by how the prompt starts. */
  title: string;
};

function useAcceptNames(): Record<FileAnswer, string> {
  const t = useExtracted();

  return {
    file: t({ description: "[noun] A document a student hands in.", message: "File" }),
    photo: t({ description: "[noun] A picture a student hands in.", message: "Photo" }),
    text: t("Typed text"),
    voice: t({ description: "[noun] A recording a student hands in.", message: "Voice" }),
  };
}

/** What's already filled in, for whoever wants it another way. */
export function OwnWorkSheet({
  onChange,
  onClose,
  shownTitle,
  work: { accepts, make, title },
}: {
  onChange: (change: Partial<OwnWork>) => void;
  onClose: () => void;
  /** The name it goes by now. */
  shownTitle: string;
  work: OwnWork;
}) {
  const t = useExtracted();
  const names = useAcceptNames();

  return (
    <FormSheet
      action={t({
        description: "[button] Closes a sheet, keeping what was picked.",
        message: "Done",
      })}
      busy={false}
      canSave={make === "writing" || accepts.length > 0}
      onClose={onClose}
      onSubmit={onClose}
      title={t({ description: "Opens what can be changed.", message: "Change it" })}
    >
      <TextField
        autoComplete="off"
        label={t({
          description: "[item-name] Over the field with what a piece of work is called.",
          id: "itemName",
          message: "Name",
        })}
        maxLength={MAX_TITLE}
        onChange={(typed) => onChange({ title: typed })}
        placeholder={shownTitle}
        value={title}
      />
      {make === "file" && (
        <Choices label={t("They hand in")}>
          {FILE_ANSWERS.map((way) => (
            <Toggle
              key={way}
              onPressedChange={(isOn) =>
                onChange({
                  accepts: isOn ? [...accepts, way] : accepts.filter((one) => one !== way),
                })
              }
              pressed={accepts.includes(way)}
              size="lg"
              variant="outline"
            >
              {names[way]}
            </Toggle>
          ))}
        </Choices>
      )}
    </FormSheet>
  );
}
