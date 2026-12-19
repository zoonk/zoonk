"use client";

import { splitExcerpt } from "@zoonk/core/library/activities/excerpt-passages";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenText, CheckIcon, ScrollText, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { z } from "zod";
import {
  ACTIVITY_CARD_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";

const learnerMarksSchema = z.array(z.string());

type SourceComparisonProps = ActivityRendererProps<"sourceComparison">;
type Source = SourceComparisonProps["content"]["fields"]["sources"][number];
type PassageState = "correct" | "incorrect" | "missed" | "marked" | "unmarked";

const SOURCE_ICONS = [ScrollText, BookOpenText] as const;

function passageState({
  isChecked,
  isMarked,
  isTarget,
}: {
  isChecked: boolean;
  isMarked: boolean;
  isTarget: boolean;
}): PassageState {
  if (!isChecked) {
    return isMarked ? "marked" : "unmarked";
  }

  if (isTarget) {
    return isMarked ? "correct" : "missed";
  }

  return isMarked ? "incorrect" : "unmarked";
}

const PASSAGE_CLASS: Record<PassageState, string> = {
  correct: "bg-success/15 text-foreground",
  incorrect: "bg-destructive/15 text-foreground",
  marked: "bg-selected-tint text-foreground",
  missed: "decoration-success-text underline decoration-2 decoration-dashed underline-offset-4",
  unmarked:
    "decoration-viz-accent/60 hover:bg-accent underline decoration-dotted decoration-2 underline-offset-4",
};

/** A mark on the phrase's last corner takes no room in the line, so a check never rewraps a source. */
function PassageMark({ isRight }: { isRight: boolean }) {
  const Mark = isRight ? CheckIcon : XIcon;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "text-background absolute -inset-e-1.5 -bottom-2 flex size-3 items-center justify-center rounded-full",
        isRight ? "bg-success" : "bg-destructive",
      )}
    >
      <Mark
        className={cn("in-data-arrives:animate-draw size-2", isRight && "[--draw-from:-24]")}
        strokeWidth={3}
      />
    </span>
  );
}

function Passage({
  disabled,
  onToggle,
  state,
  text,
}: {
  disabled: boolean;
  onToggle: () => void;
  state: PassageState;
  text: string;
}) {
  const isChecked = state === "marked" || state === "correct" || state === "incorrect";

  return (
    <span
      aria-checked={isChecked}
      aria-disabled={disabled || undefined}
      className={cn(
        "focus-visible:ring-ring/50 data-[held=checked]:bg-selected-tint data-[held=checked]:text-foreground relative rounded-sm [box-decoration-break:clone] py-0.5 outline-none focus-visible:ring-[3px] data-[held=unchecked]:bg-transparent! motion-safe:transition-colors",
        !disabled && "cursor-pointer",
        PASSAGE_CLASS[state],
      )}
      data-slot="source-passage"
      onClick={disabled ? undefined : onToggle}
      onKeyDown={(event) => {
        if (!disabled && (event.key === " " || event.key === "Enter")) {
          event.preventDefault();
          event.stopPropagation();
          onToggle();
        }
      }}
      role="checkbox"
      tabIndex={disabled ? -1 : 0}
    >
      {text}
      {(state === "correct" || state === "incorrect") && (
        <PassageMark isRight={state === "correct"} />
      )}
    </span>
  );
}

function SourceCard({
  index,
  isChecked,
  marked,
  onToggle,
  source,
}: {
  index: number;
  isChecked: boolean;
  marked: readonly string[];
  onToggle: (id: string) => void;
  source: Source;
}) {
  const Icon = SOURCE_ICONS[index % SOURCE_ICONS.length] ?? ScrollText;
  const { publisher, title, url, year } = source.citation;

  const details = [title, publisher, year === undefined ? null : String(year)]
    .filter(Boolean)
    .join(", ");

  return (
    <article aria-label={source.author} className={cn(ACTIVITY_CARD_CLASS, "flex flex-col gap-2")}>
      <header className="flex items-center gap-2.5">
        <span className="bg-viz-accent-soft text-viz-accent flex size-8 shrink-0 items-center justify-center rounded-full">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col leading-tight">
          <p className="text-sm font-semibold">{source.author}</p>
          <p className="text-muted-foreground text-xs">{source.date}</p>
        </div>
      </header>

      <blockquote className="text-reading">
        {splitExcerpt(source.excerpt, source.passages).map((segment, segmentIndex) => {
          const passage = source.passages.find((item) => item.id === segment.passageId);

          return passage ? (
            <Passage
              disabled={isChecked}
              key={passage.id}
              onToggle={() => onToggle(passage.id)}
              state={passageState({
                isChecked,
                isMarked: marked.includes(passage.id),
                isTarget: passage.isTarget,
              })}
              text={segment.text}
            />
          ) : (
            // oxlint-disable-next-line react/no-array-index-key -- The text between passages is fixed and has no ID, so its place is its identity.
            <span key={segmentIndex}>{segment.text}</span>
          );
        })}
      </blockquote>

      <p className="text-muted-foreground text-xs">
        {url ? (
          <a className="soft-link" href={url} rel="noreferrer" target="_blank">
            {details}
          </a>
        ) : (
          details
        )}
      </p>
    </article>
  );
}

/** `null` when a checked screen's answer doesn't hold the learner's marks (a choice check): it shows what to mark. */
function startingMarks({
  answer,
  phase,
}: Pick<SourceComparisonProps, "answer" | "phase">): string[] | null {
  if (answer?.kind === "selection") {
    return answer.ids;
  }

  return phase === "checked" ? null : [];
}

export function SourceComparisonActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: SourceComparisonProps) {
  const t = useExtracted();
  const space = useSentenceSpace();
  const { check, fields } = content;

  const [learnerMarks, setLearnerMarks] = usePracticeState("learnerMarks", learnerMarksSchema, () =>
    startingMarks({ answer, phase }),
  );

  const isChecked = phase === "checked";
  const passages = fields.sources.flatMap((source) => source.passages);

  const marked =
    learnerMarks ?? passages.filter((passage) => passage.isTarget).map((passage) => passage.id);

  function toggle(id: string) {
    const next = marked.includes(id) ? marked.filter((item) => item !== id) : [...marked, id];
    setLearnerMarks(next);

    if (check.kind === "interaction") {
      onAnswerChange(next.length > 0 ? { ids: next, kind: "selection" } : null);
    }
  }

  const markedTexts = passages
    .filter((passage) => marked.includes(passage.id))
    .map((passage) => passage.text);

  const found = passages.some((passage) => passage.isTarget && marked.includes(passage.id));
  const missed = passages.some((passage) => passage.isTarget && !marked.includes(passage.id));
  const wrong = passages.some((passage) => !passage.isTarget && marked.includes(passage.id));

  const showsFound = found && (learnerMarks === null || missed || wrong);

  function describeMarks() {
    if (learnerMarks === null) {
      return t("What to mark: {passages}.", { passages: markedTexts.join("; ") });
    }

    return markedTexts.length > 0
      ? t("You marked: {passages}.", { passages: markedTexts.join("; ") })
      : t("Nothing marked yet.");
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <ActivityCanvasLabel className="text-foreground text-sm font-medium">
        {fields.markPrompt}
      </ActivityCanvasLabel>

      <div className="flex flex-col gap-2">
        {fields.sources.map((source, index) => (
          <SourceCard
            index={index}
            isChecked={isChecked}
            key={source.id}
            marked={marked}
            onToggle={toggle}
            source={source}
          />
        ))}
      </div>

      {/* The key to the current marks is laid out from the start, unseen until the check, so the check moves nothing. */}
      <div
        aria-hidden="true"
        className={cn(
          "text-muted-foreground flex min-h-4 flex-wrap gap-x-4 gap-y-1 text-xs",
          !isChecked && "invisible",
        )}
      >
        {showsFound && (
          <span className="flex items-center gap-1.5">
            <span className="bg-success/15 h-3 w-4 rounded-sm" />
            {t("What to mark")}
          </span>
        )}
        {missed && (
          <span className="flex items-center gap-1.5">
            <span className="border-success-text w-4 border-b-2 border-dashed" />
            {t({
              description:
                "[unmarked-passage] A passage the learner should have marked during source comparison.",
              message: "Missed",
            })}
          </span>
        )}
        {wrong && (
          <span className="flex items-center gap-1.5">
            <span className="bg-destructive/15 h-3 w-4 rounded-sm" />
            {t({
              description: "Legend entry: a passage the learner marked by mistake.",
              message: "Wrong mark",
            })}
          </span>
        )}
      </div>

      <ActivityTextAlternative>
        {t("Two sources to compare: {first} and {second}.", {
          first: `${fields.sources[0]?.author ?? ""}, ${fields.sources[0]?.date ?? ""}`,
          second: `${fields.sources[1]?.author ?? ""}, ${fields.sources[1]?.date ?? ""}`,
        })}
        {space}
        {describeMarks()}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
