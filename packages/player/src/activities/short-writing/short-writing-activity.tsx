"use client";

import { WRITING_LIMIT, readWriting } from "@zoonk/core/library/activities/templates/short-writing";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { MarkedWords, WritingFeedback } from "../_components/writing-feedback";
import { type ActivityRendererProps } from "../activity-renderer";

/** The field and the text it holds once sent take the same room, so a check moves nothing. */
const TEXT_CLASS =
  "min-h-24 w-full rounded-xl border px-3 py-2.5 text-base leading-relaxed whitespace-pre-wrap md:text-base";

/** A text to write for somebody. Once sent it stays where it was written, its words marked. */
export function ShortWritingActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
  readings: result,
}: ActivityRendererProps<"shortWriting">) {
  const t = useExtracted();
  const { fields } = content;
  const { complete, readings } = readWriting(fields, answer);
  const pairs = answer?.kind === "assignment" ? answer.pairs : {};
  const filled = readings.parts.every(({ text }) => text.trim());
  const isChecked = phase === "checked";
  const feedback = result?.kind === "shortWriting" ? result.feedback : undefined;

  return (
    <ActivityCanvas className="gap-4 bg-transparent p-0 wrap-anywhere" labelId={labelId}>
      {fields.parts.map(({ id, label, original }, index) => {
        const text = readings.parts[index]?.text ?? "";

        return (
          <div className="flex flex-col gap-2" key={id}>
            {original && (
              <p className="bg-muted text-muted-foreground w-fit max-w-full rounded-xl px-3 py-2 whitespace-pre-wrap line-through">
                {original}
              </p>
            )}
            <p className="text-muted-foreground text-sm" id={`${labelId}-${id}`}>
              {label}
            </p>
            {isChecked ? (
              <p className={cn(TEXT_CLASS, "bg-background")}>
                <MarkedWords feedback={feedback} text={text} />
              </p>
            ) : (
              <Textarea
                dir="auto"
                aria-labelledby={`${labelId}-${id}`}
                className={TEXT_CLASS}
                maxLength={WRITING_LIMIT}
                onChange={(event) =>
                  onAnswerChange({
                    kind: "assignment",
                    pairs: { ...pairs, [id]: event.target.value },
                  })
                }
                rows={3}
                value={text}
              />
            )}
          </div>
        );
      })}

      {!isChecked && filled && !complete && (
        <p className="text-muted-foreground text-sm" role="status">
          {t("In your own words")}
        </p>
      )}

      {isChecked && (
        <WritingFeedback
          feedback={feedback}
          sample={fields.parts.map(({ sample }) => sample).join("\n\n")}
        />
      )}
    </ActivityCanvas>
  );
}
