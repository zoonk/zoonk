"use client";

import { type WritingTaskContent } from "@zoonk/core/schools/library/writing-task-content";
import { FILE_ANSWERS, type FileAnswer } from "@zoonk/core/schools/work/file-answers";
import { type RubricPoint } from "@zoonk/core/schools/writing/rubric-point";
import { type Rubrics } from "@zoonk/core/schools/writing/see-rubrics";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { Choices } from "../app/choices";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";
import { RubricFields } from "../writing/rubric-fields";

const MAX_TITLE = 120;

/** What a teacher asks for in their own words. */
export type OwnWork = {
  accepts: FileAnswer[];
  /** Which of our lists of points it's read for. */
  kind: WritingTaskContent["kind"];
  make: "file" | "writing";
  prompt: string;
  /** What a text is read for. Empty when it's read as it is. */
  rubric: RubricPoint[];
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
  rubrics,
  shownTitle,
  work: { accepts, kind, make, rubric, title },
}: {
  onChange: (change: Partial<OwnWork>) => void;
  onClose: () => void;
  /** What a text could be read for. Null for anything else. */
  rubrics: Rubrics | null;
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
      {rubrics && (
        <RubricFields
          initialKind={kind}
          onChange={(points) => onChange({ rubric: points })}
          points={rubric}
          rubrics={rubrics}
        />
      )}
    </FormSheet>
  );
}
