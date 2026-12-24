"use client";

import { type WritingTaskContent } from "@zoonk/core/schools/library/writing-task-content";
import { FILE_ANSWERS, type FileAnswer, MAX_PROMPT } from "@zoonk/core/schools/work/file-answers";
import { type RubricPoint } from "@zoonk/core/schools/writing/rubric-point";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { Choices } from "../app/choices";

const MAX_TITLE = 120;

/** What a teacher asks for in their own words. */
export type OwnWork = {
  accepts: FileAnswer[];
  make: "file" | "writing";
  prompt: string;
  /** What a text is read for. Empty when it's read as it is. */
  rubric: RubricPoint[];
  /** What a class reads before it writes. */
  texts: WritingTaskContent["texts"];
  title: string;
};

function useAcceptNames(): Record<FileAnswer, string> {
  const t = useExtracted();

  return {
    file: t({ description: "[noun] A document a student hands in.", message: "File" }),
    photo: t({ description: "[noun] A picture a student hands in.", message: "Photo" }),
    text: t({
      description: "[reading-passage] Words a student types to hand in.",
      message: "Text",
    }),
    voice: t({ description: "[noun] A recording a student hands in.", message: "Voice" }),
  };
}

export function OwnWorkFields({
  onChange,
  work: { accepts, make, prompt, title },
}: {
  onChange: (change: Partial<OwnWork>) => void;
  work: OwnWork;
}) {
  const t = useExtracted();
  const [titleId, promptId] = [useId(), useId()];
  const names = useAcceptNames();

  return (
    <>
      <Field>
        <FieldLabel htmlFor={titleId}>{t("Title")}</FieldLabel>
        <Input
          autoComplete="off"
          id={titleId}
          maxLength={MAX_TITLE}
          onChange={(event) => onChange({ title: event.target.value })}
          value={title}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={promptId}>{t("What to do")}</FieldLabel>
        <Textarea
          className="min-h-28"
          id={promptId}
          maxLength={MAX_PROMPT}
          onChange={(event) => onChange({ prompt: event.target.value })}
          value={prompt}
        />
      </Field>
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
    </>
  );
}
