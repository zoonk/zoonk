"use client";

import { getTimeOfDay } from "@/lib/school-clock";
import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { type WritingToCheck } from "@zoonk/core/schools/writing/writing-to-check";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { ClipboardPasteIcon, EyeIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TeacherWords } from "../work/teacher-words";
import { LevelBars, LevelPicker } from "./level-bars";
import { MarkedText } from "./marked-text";

const MAX_REASON = 300;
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

function PointRow({
  isOpen,
  onChange,
  onToggle,
  passage,
  point,
  row: { criterion, description },
}: {
  isOpen: boolean;
  onChange: (change: Partial<DecidedPoint>) => void;
  onToggle: () => void;
  /** The words it's about. */
  passage: string;
  point: DecidedPoint;
  row: Rubric[number];
}) {
  const t = useExtracted();
  const { level, reason } = point;

  return (
    <li className="border-b last:border-b-0">
      <button
        aria-expanded={isOpen}
        className="focus-visible:ring-ring/50 hover:bg-muted/50 -mx-3 flex w-[calc(100%+(--spacing(6)))] flex-col gap-1.5 rounded-xl px-3 py-4 text-start outline-none focus-visible:ring-[3px]"
        onClick={onToggle}
        type="button"
      >
        <span className="flex w-full items-center justify-between gap-4">
          <span className="text-base font-semibold">{criterion}</span>
          {!isOpen && <LevelBars level={level} />}
        </span>
        {!isOpen && reason && (
          <span className="text-muted-foreground text-sm leading-5 text-pretty">{reason}</span>
        )}
      </button>
      {isOpen && (
        <div className="flex flex-col gap-3 pb-5">
          {description && (
            <p className="text-muted-foreground text-sm leading-5 text-pretty">{description}</p>
          )}
          {/* On a phone the text itself is off the screen by now. */}
          {passage && (
            <p className="bg-muted/60 line-clamp-4 rounded-xl px-3 py-2 text-sm leading-6 wrap-anywhere lg:hidden">
              {passage}
            </p>
          )}
          <LevelPicker
            label={criterion}
            level={level}
            onPick={(next) => onChange({ level: next })}
          />
          <Textarea
            aria-label={t({
              description: "Why a text got what it got for one point, in words its student reads.",
              message: "Why, for {point}",
              values: { point: criterion },
            })}
            className="min-h-16 text-sm"
            maxLength={MAX_REASON}
            onChange={(event) => onChange({ reason: event.target.value })}
            placeholder={t({ description: "Placeholder: why a text got this.", message: "Why" })}
            value={reason}
          />
        </div>
      )}
    </li>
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
              "Over what AI suggested about a student's text before the teacher reads it. It can be wrong.",
            message: "First read by AI. Change anything.",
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

/** A student's text beside what it's read for. Pressing a point shows its passage and lets it be changed. */
export function WritingToRead({
  children,
  files,
  onChange,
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
  points: DecidedPoint[];
  rubric: Rubric;
  text: string;
  timeZone: string;
  writing: WritingToCheck;
}) {
  const t = useExtracted();
  const [openId, setOpenId] = useState<string | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const before = earlier.find(({ id }) => id === shownId) ?? null;

  const change = (id: string, next: Partial<DecidedPoint>) =>
    onChange(points.map((point) => (point.id === id ? { ...point, ...next } : point)));

  const open = (id: string) => {
    const next = openId === id ? null : id;
    setOpenId(next);
    setShownId(null);

    if (next) {
      document
        .querySelector(`[data-mark="${next}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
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
                  description: "One of the versions of a student's text, the first one 1.",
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
      <div className={cn("flex min-w-0 flex-col gap-6", rubric.length > 0 && "lg:-mt-2")}>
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
                    isOpen={openId === row.id}
                    key={row.id}
                    onChange={(next) => change(row.id, next)}
                    onToggle={() => open(row.id)}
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
