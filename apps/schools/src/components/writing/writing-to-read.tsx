"use client";

import { getTimeOfDay } from "@/lib/school-clock";
import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { type WritingToCheck } from "@zoonk/core/schools/writing/writing-to-check";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { ClipboardPasteIcon, EyeIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TeacherWords } from "../work/teacher-words";
import { MarkedText } from "./marked-text";
import { PointRow } from "./point-row";
import { type useOpenPoint } from "./use-open-point";

const MOST_PASTES = 3;

type Rubric = ToCheck["rubric"];

/** When something long was pasted, said once and never explained. */
function Pasted({ at, timeZone }: { at: readonly string[]; timeZone: string }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <ClipboardPasteIcon aria-hidden="true" className="size-4 shrink-0" />
      {at.slice(-MOST_PASTES).map((time) => (
        <span key={time}>
          {t({
            description: "A fact about a student's text: a long piece was pasted at {time}.",
            message: "Pasted at {time}",
            values: { time: formatTimeOfDay({ locale, time: getTimeOfDay(time, timeZone) }) },
          })}
        </span>
      ))}
    </p>
  );
}

function FirstReadNote({ firstRead }: Pick<WritingToCheck, "firstRead">) {
  const t = useExtracted();

  if (firstRead === "none") {
    return null;
  }

  const [Icon, words] =
    firstRead === "ready"
      ? ([
          SparklesIcon,
          t({
            description:
              "Over the passages and words AI suggested about a student's text. It can be wrong, and only the teacher grades.",
            message: "Suggested by AI. You grade.",
          }),
        ] as const)
      : ([
          EyeIcon,
          t({
            description: "AI couldn't judge a student's text well enough to suggest anything.",
            message: "Read this one yourself",
          }),
        ] as const);

  return (
    <p className="text-muted-foreground flex items-center gap-2 pb-2 text-sm">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {words}
    </p>
  );
}

/** A student's text beside what it's read for, one point open at a time. */
export function WritingToRead({
  children,
  files,
  onChange,
  open: { focus, goOn, isAsking, openId, openIds, showPoint, toggle },
  points,
  rubric,
  text,
  timeZone,
  writing: { earlier, firstRead, pastedAt },
}: {
  /** The words back, under the points. */
  children: React.ReactNode;
  /** The photo of the page, when there's one. */
  files: React.ReactNode;
  onChange: (points: DecidedPoint[]) => void;
  open: ReturnType<typeof useOpenPoint>;
  points: DecidedPoint[];
  rubric: Rubric;
  text: string;
  timeZone: string;
  writing: WritingToCheck;
}) {
  const t = useExtracted();
  const [shownId, setShownId] = useState<string | null>(null);
  const before = earlier.find(({ id }) => id === shownId) ?? null;

  const change = (id: string, next: Partial<DecidedPoint>) => {
    const after = points.map((point) => (point.id === id ? { ...point, ...next } : point));
    onChange(after);
    return after;
  };

  const grade = (id: string, level: number | null) => {
    const after = change(id, { level });

    if (level !== null) {
      goOn(id, after);
    }
  };

  const open = (id: string) => {
    setShownId(null);
    showPoint(id);
  };

  const marks = points.flatMap(({ id, level, span }) => {
    const row = rubric.find((one) => one.id === id);
    return span && row ? [{ id, label: row.criterion, level, span }] : [];
  });

  return (
    <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-5">
        {earlier.length > 0 && (
          <div aria-label={t("Versions")} className="flex flex-wrap gap-2" role="group">
            {[...earlier.map(({ id }) => id), null].map((id, index) => (
              <Toggle
                key={id ?? "now"}
                onPressedChange={() => setShownId(id)}
                pressed={shownId === id}
                size="sm"
                variant="outline"
              >
                {t({
                  description: "[text] One of the versions of a student's text, the first one 1.",
                  message: "Version {number, number}",
                  values: { number: index + 1 },
                })}
              </Toggle>
            ))}
          </div>
        )}
        {before ? (
          <>
            {before.reply && (
              <TeacherWords label={t("What you wrote about it")}>{before.reply}</TeacherWords>
            )}
            <MarkedText marks={[]} openId={null} text={before.text} />
          </>
        ) : (
          <>
            {text && (
              <MarkedText
                marks={marks}
                onOpen={open}
                onSelect={openId ? (span) => change(openId, { span }) : undefined}
                openId={openId}
                text={text}
              />
            )}
            {files}
            {pastedAt.length > 0 && <Pasted at={pastedAt} timeZone={timeZone} />}
          </>
        )}
      </div>
      {/* Beside a long text, the points stay where they are while it scrolls to the next passage. */}
      <div
        className={cn(
          "flex min-w-0 flex-col gap-6 lg:sticky lg:top-20",
          rubric.length > 0 && "lg:-mt-2",
        )}
      >
        {rubric.length > 0 && (
          <div>
            <FirstReadNote firstRead={firstRead} />
            <ul>
              {rubric.map((row) => {
                const point = points.find(({ id }) => id === row.id) ?? {
                  id: row.id,
                  level: null,
                  reason: "",
                  span: null,
                };

                return (
                  <PointRow
                    isMissing={isAsking && point.level === null}
                    isOpen={openIds.includes(row.id)}
                    isActive={openIds.length > 1 && openId === row.id}
                    onFocus={() => focus(row.id)}
                    key={row.id}
                    onChange={(next) => change(row.id, next)}
                    onGrade={(level) => grade(row.id, level)}
                    onToggle={() => {
                      setShownId(null);
                      toggle(row.id);
                    }}
                    passage={point.span ? text.slice(point.span.start, point.span.end) : ""}
                    point={point}
                    row={row}
                  />
                );
              })}
            </ul>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
