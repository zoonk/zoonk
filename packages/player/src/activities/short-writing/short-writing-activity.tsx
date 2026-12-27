"use client";

import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { WRITING_LIMIT, readWriting } from "@zoonk/core/library/activities/templates/short-writing";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";

type Props = ActivityRendererProps<"shortWriting">;

type Feedback = Extract<ActivityReadings, { kind: "shortWriting" }>["feedback"];

function MarkedAnswer({ text, feedback }: { text: string; feedback: Feedback }) {
  const t = useExtracted();
  const start = feedback ? text.indexOf(feedback.quote) : -1;

  if (!feedback || start < 0) {
    return text;
  }

  const { kind, quote } = feedback;
  const right = kind === "strength";
  const Icon = right ? CheckIcon : XIcon;

  return (
    <>
      {text.slice(0, start)}
      <mark
        className={cn(
          "text-foreground rounded-meter box-decoration-clone underline underline-offset-2",
          kind === "revision" && "bg-warning/15",
          right && "bg-success/15",
          kind === "conflict" && "bg-destructive/15",
        )}
      >
        {kind !== "revision" && (
          <>
            <Icon
              aria-hidden="true"
              className={cn(
                "me-0.5 inline size-4",
                right ? "text-success-text" : "text-destructive-text",
              )}
            />
            <span className="sr-only">{right ? t("Correct answer") : t("Incorrect")}</span>
          </>
        )}
        {quote}
      </mark>
      {text.slice(start + quote.length)}
    </>
  );
}

function Comparison({
  answer,
  content,
  readings: result,
}: Pick<Props, "answer" | "content" | "readings">) {
  const feedback = result?.kind === "shortWriting" ? result.feedback : undefined;
  const t = useExtracted();
  const { parts } = content.fields;
  const { readings } = readWriting(content.fields, answer);
  const rewrite = parts.some(({ original }) => original);

  if (!rewrite && parts.length === 1) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-sm">{parts[0]?.label}</p>
        <p className="font-medium whitespace-pre-wrap">
          <MarkedAnswer text={readings.parts[0]?.text ?? ""} feedback={feedback} />
        </p>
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
      <tbody className={cn("divide-y", rewrite && "border-t")}>
        {parts.map(({ id, label, original }, index) => (
          <tr className="align-top" key={id}>
            <th
              scope="row"
              className="text-muted-foreground py-3 pe-2 text-start font-normal whitespace-pre-wrap"
            >
              {original ?? label}
            </th>
            <td className="py-3 ps-2 font-medium whitespace-pre-wrap">
              <MarkedAnswer text={readings.parts[index]?.text ?? ""} feedback={feedback} />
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
  readings: result,
}: Props) {
  const t = useExtracted();
  const { fields } = content;
  const { readings, complete } = readWriting(fields, answer);
  const pairs = answer?.kind === "assignment" ? answer.pairs : {};
  const filled = readings.parts.every(({ text }) => text.trim());

  return (
    <ActivityCanvas className="gap-4 bg-transparent p-0 wrap-anywhere" labelId={labelId}>
      {phase === "checked" ? (
        <Comparison answer={answer} content={content} readings={result} />
      ) : (
        <>
          <p className="whitespace-pre-wrap">{fields.situation}</p>
          <div className="flex flex-col gap-4 empty:hidden">
            {fields.parts.map(
              ({ id, label, original }, index) =>
                (!preview || original) && (
                  <label key={id} className="flex flex-col gap-2">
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
