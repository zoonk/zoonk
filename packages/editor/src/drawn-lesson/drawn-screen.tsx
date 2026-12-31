"use client";

import { type DrawnDetail, type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import {
  type DrawnExplanation,
  drawnBoardSchema,
  drawnExplanationSchema,
} from "@zoonk/core/library/drawings/drawn-contract";
import { type DrawnLine as Line } from "@zoonk/core/library/drawings/drawn-lines";
import { cn } from "@zoonk/ui/lib/utils";
import { isJsonObject } from "@zoonk/utils/json";
import { CheckIcon, CornerDownRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type DrawnDraft, sayOnPicture } from "./drawn-draft";
import { DrawnBoard, DrawnMap } from "./drawn-ends";
import { DrawnIcon, type Editing, Lines } from "./drawn-parts";
import { PictureWords } from "./picture-words";

/** What a press or a try comes to: what it's called, then why. */
function Outcomes({ lines, ...editing }: Editing & { lines: readonly Line[] }) {
  const words = lines.filter(({ role }) => role === "right" || role === "miss");

  return (
    <ul className="flex flex-col gap-6">
      {words.map((word) => {
        const Mark = word.role === "right" ? CheckIcon : CornerDownRightIcon;
        const why = lines[lines.indexOf(word) + 1];

        return (
          <li className="flex gap-3" key={word.at}>
            <Mark
              aria-hidden="true"
              className={cn(
                "mt-1 size-4 shrink-0",
                word.role === "right" ? "text-success-text" : "text-muted-foreground",
              )}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <Lines {...editing} lines={why?.role === "why" ? [word, why] : [word]} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function readDrawn(content: LessonScreen["content"]): DrawnExplanation | null {
  const drawn = drawnExplanationSchema.safeParse(content.drawn);
  return drawn.success ? drawn.data : null;
}

const isOutcome = ({ role }: Line) => role === "right" || role === "miss" || role === "why";

/** What people see first, and beside it what comes out once they press. */
function DrawnMoment({
  detail: { drawing },
  drawn,
  lines,
  ...editing
}: Editing & {
  detail: DrawnDetail;
  drawn: Extract<DrawnExplanation, { kind: "still" | "try" | "watch" }>;
  lines: readonly Line[];
}) {
  const t = useExtracted();
  const { canEdit, written } = editing;
  const { draft, problems, update } = written;

  const picture = {
    canEdit,
    drawing,
    onPicture: draft.onPicture,
    onSay: (now: string, text: string) =>
      update((current: DrawnDraft) => sayOnPicture(current, now, text)),
    problems: new Set(problems.keys()),
  };

  const start = drawn.kind === "still" ? drawn.place : drawn.start;
  const end = drawn.kind === "watch" ? drawn.place : null;

  return (
    <div className={cn("grid gap-x-12 gap-y-10", drawn.kind !== "still" && "lg:grid-cols-2")}>
      <div className="flex min-w-0 flex-col gap-5">
        <PictureWords
          {...picture}
          alt={t("What people see first")}
          look={drawn.kind === "still" ? drawn.look : undefined}
          place={start}
        />
        <Lines {...editing} lines={lines.filter((line) => !isOutcome(line))} />
      </div>
      {drawn.kind !== "still" && (
        <div className="flex min-w-0 flex-col gap-5 max-lg:border-t max-lg:pt-10">
          {end !== null && (
            <PictureWords {...picture} alt={t("What comes out")} hasPlayed place={end} />
          )}
          <Outcomes {...editing} lines={lines.filter((line) => isOutcome(line))} />
        </div>
      )}
    </div>
  );
}

function readIcons(content: LessonScreen["content"]): string[] {
  const { drawn } = content;

  if (typeof drawn !== "object" || drawn === null || Array.isArray(drawn)) {
    return [];
  }

  const rows = drawn.pictures ?? drawn.rows;

  return Array.isArray(rows)
    ? rows.flatMap((row) =>
        typeof row === "object" && row && "icon" in row && typeof row.icon === "string"
          ? [row.icon]
          : [],
      )
    : [];
}

/** The lesson's first screen: its pictures in a row, then what it's about. */
function DrawnOpening({
  detail,
  icons,
  lines,
  ...editing
}: Editing & { detail: DrawnDetail; icons: readonly string[]; lines: readonly Line[] }) {
  const labels = lines.filter(({ role }) => role === "label");

  return (
    <div className="flex max-w-xl flex-col gap-8">
      <ul className="flex items-start gap-8">
        {labels.map((label, index) => (
          <li
            className="flex min-w-0 flex-1 flex-col items-center gap-3 text-center"
            key={label.at}
          >
            <DrawnIcon detail={detail} name={icons[index]} size={64} />
            <Lines {...editing} lines={[label]} />
          </li>
        ))}
      </ul>
      <Lines {...editing} lines={lines.filter((line) => !labels.includes(line))} />
    </div>
  );
}

/** What it's for: a few rows, each with its picture, its name and what it does. */
function DrawnRows({
  detail,
  icons,
  lines,
  ...editing
}: Editing & { detail: DrawnDetail; icons: readonly string[]; lines: readonly Line[] }) {
  const first = lines.findIndex(({ role }) => role === "label");
  const rows = lines.slice(first);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <Lines {...editing} lines={lines.slice(0, first)} />
      <ul className="flex flex-col gap-5">
        {rows.map(
          (label, index) =>
            label.role === "label" && (
              <li className="flex items-center gap-4" key={label.at}>
                <DrawnIcon detail={detail} name={icons[index / 2]} size={48} />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Lines {...editing} lines={rows.slice(index, index + 2)} />
                </div>
              </li>
            ),
        )}
      </ul>
    </div>
  );
}

/** One screen of the lesson as people see it, whole, with every word of it there to change. */
export function DrawnScreen({
  detail,
  lines,
  screen,
  ...editing
}: Editing & {
  detail: DrawnDetail;
  lines: readonly Line[];
  /** Left out for the map at the lesson's end, which isn't one of its screens. */
  screen?: LessonScreen;
}) {
  const drawn = screen ? readDrawn(screen.content) : null;

  if (drawn && drawn.kind !== "tool" && drawn.kind !== "uses") {
    return <DrawnMoment {...editing} detail={detail} drawn={drawn} lines={lines} />;
  }

  if (!screen) {
    return <DrawnMap {...editing} lines={lines} />;
  }

  const board = drawnBoardSchema.safeParse(
    isJsonObject(screen.content.fields) ? screen.content.fields.drawn : null,
  );

  if (board.success) {
    return <DrawnBoard {...editing} board={board.data} detail={detail} lines={lines} />;
  }

  const icons = readIcons(screen.content);

  if (icons.length > 0) {
    const Pictures = screen.kind === "hook" ? DrawnOpening : DrawnRows;
    return <Pictures {...editing} detail={detail} icons={icons} lines={lines} />;
  }

  return (
    <div className="flex max-w-xl flex-col gap-5">
      <Lines {...editing} lines={lines} />
    </div>
  );
}
