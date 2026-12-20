"use client";

import { readMarks } from "@zoonk/core/library/activities/excerpt-passages";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { MarkedExcerpt, toggleMark } from "../_components/marked-excerpt";
import { type ActivityRendererProps } from "../activity-renderer";

type Props = ActivityRendererProps<"markText">;

export function MarkTextResults({ answer, content }: Pick<Props, "answer" | "content">) {
  const t = useExtracted();
  const { passages } = content.fields;
  const { readings } = readMarks(content.fields, answer?.kind === "selection" ? answer.ids : []);

  function describe(id: string) {
    if (readings.found.includes(id)) {
      return t("Correct answer");
    }

    if (readings.wrong.includes(id)) {
      return t({
        description: "Legend entry: a passage the learner marked by mistake.",
        message: "Wrong mark",
      });
    }

    if (readings.missed.includes(id)) {
      return t({
        description:
          "[unmarked-passage] A passage the learner should have marked during source comparison.",
        message: "Missed",
      });
    }
  }

  const targets = passages.filter((item) => item.target);
  const groups = Map.groupBy(targets, (item) => item.target?.side);

  const results = [
    ...[...groups.values()].flat(),
    ...passages.filter((item) => readings.wrong.includes(item.id)),
  ];

  function result(item: Props["content"]["fields"]["passages"][number]) {
    const { id, text, target } = item;
    const missed = readings.missed.includes(id);
    const TargetIcon = missed ? MinusIcon : CheckIcon;
    const Icon = target ? TargetIcon : XIcon;

    return (
      <div
        key={id}
        className="flex flex-col gap-1 py-2 text-sm @xs:flex-row @xs:items-baseline @xs:justify-between @xs:gap-3"
      >
        <div className="flex min-w-0 items-baseline gap-1.5">
          <Icon
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 self-center",
              target ? "text-success-text" : "text-destructive",
            )}
          />
          <div className="font-medium">
            {text}
            {target?.side && (
              <p className="text-muted-foreground text-xs font-normal">{target.side}</p>
            )}
          </div>
        </div>
        <p className="@xs:max-w-[68%] @xs:text-end">
          <span className={cn(target && !missed && "sr-only", missed && "text-muted-foreground")}>
            {describe(id)}
          </span>
          {missed && " · "}
          {target && !missed && " "}
          {target?.reason}
        </p>
      </div>
    );
  }

  return <div className="@container divide-y border-y">{results.map((item) => result(item))}</div>;
}

export function MarkTextActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
  preview,
  showsDebrief,
}: Props) {
  const format = useFormatter();
  const { fields } = content;
  const { author, title, excerpt, passages } = fields;
  const checked = phase === "checked";
  const marked = answer?.kind === "selection" ? answer.ids : [];
  const { total, valid } = readMarks(fields, marked);

  function toggle(id: string) {
    const ids = total === 1 && !marked.includes(id) ? [id] : toggleMark(marked, id);
    onAnswerChange(ids.length > 0 ? { ids, kind: "selection" } : null);
  }

  return (
    <div className="flex flex-col gap-3 wrap-anywhere">
      <ActivityCanvas className="bg-transparent p-0" labelId={labelId}>
        {(title || author) && (
          <header>
            {title && <p className="font-medium">{title}</p>}
            {author && <p className="text-muted-foreground text-sm">{author}</p>}
          </header>
        )}
        <blockquote className="text-lg leading-9 whitespace-pre-wrap" dir="auto">
          {preview ? (
            excerpt
          ) : (
            <MarkedExcerpt
              excerpt={excerpt}
              passages={passages.map((item) => ({ ...item, isTarget: Boolean(item.target) }))}
              isChecked={checked}
              showUnmarked={!checked}
              marked={marked}
              onToggle={toggle}
            />
          )}
        </blockquote>
      </ActivityCanvas>
      {!preview && !showsDebrief && total > 1 && (
        <output
          className={cn(
            "text-sm tabular-nums",
            valid ? "text-muted-foreground" : "text-destructive",
          )}
        >
          {format.number(marked.length)}
          {" / "}
          {format.number(total)}
        </output>
      )}
      {showsDebrief && <MarkTextResults answer={answer} content={content} />}
    </div>
  );
}
