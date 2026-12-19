"use client";

import { WRITING_LIMIT, readWriting } from "@zoonk/core/library/activities/templates/short-writing";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";

type Props = ActivityRendererProps<"shortWriting">;

function Comparison({ answer, content }: Pick<Props, "answer" | "content">) {
  const t = useExtracted();
  const { parts } = content.fields;
  const { readings } = readWriting(content.fields, answer);
  const rewrite = parts.some(({ original }) => original);

  if (!rewrite && parts.length === 1) {
    return (
      <div className="flex flex-col gap-2 border-y py-3">
        <p className="text-muted-foreground text-sm">{parts[0]?.label}</p>
        <p className="font-medium whitespace-pre-wrap">{readings.parts[0]?.text}</p>
      </div>
    );
  }

  return (
    <table className="w-full table-fixed text-start wrap-anywhere">
      {rewrite && (
        <thead className="text-muted-foreground text-sm">
          <tr>
            <th className="pb-3 text-start font-normal">{t("Before")}</th>
            <th className="ps-2 pb-3 text-start font-normal">{t("Your answer")}</th>
          </tr>
        </thead>
      )}
      <tbody className="border-b">
        {parts.map(({ id, label, original }, index) => (
          <tr className="border-t align-top" key={id}>
            <th
              scope="row"
              className="text-muted-foreground py-3 pe-2 text-start font-normal whitespace-pre-wrap"
            >
              {original ?? label}
            </th>
            <td className="py-3 ps-2 font-medium whitespace-pre-wrap">
              {readings.parts[index]?.text}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ShortWritingActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
  preview,
}: Props) {
  const t = useExtracted();
  const { fields } = content;
  const { readings, complete } = readWriting(fields, answer);
  const pairs = answer?.kind === "assignment" ? answer.pairs : {};
  const filled = readings.parts.every(({ text }) => text.trim());

  return (
    <ActivityCanvas className="gap-4 bg-transparent p-0 wrap-anywhere" labelId={labelId}>
      {phase === "checked" ? (
        <Comparison answer={answer} content={content} />
      ) : (
        <>
          <p className="whitespace-pre-wrap">{fields.situation}</p>
          <div className="divide-y border-y empty:hidden">
            {fields.parts.map(
              ({ id, label, original }, index) =>
                (!preview || original) && (
                  <label key={id} className="flex flex-col gap-2 py-3">
                    <span className="text-muted-foreground text-sm">{label}</span>
                    {original && <span className="whitespace-pre-wrap">{original}</span>}
                    {!preview && (
                      <Textarea
                        aria-label={label}
                        className="min-h-12 rounded-xl"
                        maxLength={WRITING_LIMIT}
                        rows={1}
                        value={readings.parts[index]?.text ?? ""}
                        onChange={(event) =>
                          onAnswerChange({
                            kind: "assignment",
                            pairs: { ...pairs, [id]: event.target.value },
                          })
                        }
                      />
                    )}
                  </label>
                ),
            )}
          </div>
          {!preview && filled && !complete && (
            <p className="text-muted-foreground text-sm" role="status">
              {t("In your own words")}
            </p>
          )}
        </>
      )}
    </ActivityCanvas>
  );
}
