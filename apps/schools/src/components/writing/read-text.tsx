"use client";

import { getTimeOfDay } from "@/lib/school-clock";
import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint, type Span } from "@zoonk/core/schools/writing/writing-points";
import { type WritingToCheck } from "@zoonk/core/schools/writing/writing-to-check";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Toggle } from "@zoonk/ui/components/toggle";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { ClipboardPasteIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TeacherWords } from "../work/teacher-words";
import { MarkedText } from "./marked-text";

const MOST_PASTES = 3;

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

/** A student's text with the passage each point is about, and the versions before it. */
export function ReadText({
  files,
  onOpen,
  onSelect,
  openId,
  points,
  rubric,
  text,
  timeZone,
  writing: { earlier, pastedAt },
}: {
  /** The photo of the page, when there's one. */
  files: React.ReactNode;
  /** A passage somebody pressed, by its point. */
  onOpen: (id: string) => void;
  /** Words picked in the text, for the point that's open. */
  onSelect?: (span: Span) => void;
  openId: string | null;
  points: readonly DecidedPoint[];
  rubric: ToCheck["rubric"];
  text: string;
  timeZone: string;
  writing: WritingToCheck;
}) {
  const t = useExtracted();
  const [shownId, setShownId] = useState<string | null>(null);
  const before = earlier.find(({ id }) => id === shownId) ?? null;

  const marks = points.flatMap(({ id, level, span }) => {
    const row = rubric.find((one) => one.id === id);
    return span && row ? [{ id, label: row.criterion, level, span }] : [];
  });

  return (
    <div className="flex flex-col gap-5">
      {earlier.length > 0 && (
        <div aria-label={t("Versions")} className="flex flex-wrap gap-2" role="group">
          {[...earlier.map(({ id }) => id), null].map((id, index) => (
            <Toggle
              key={id ?? "now"}
              onPressedChange={() => setShownId(id)}
              pressed={shownId === id}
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
              onOpen={onOpen}
              onSelect={onSelect}
              openId={openId}
              text={text}
            />
          )}
          {files}
          {pastedAt.length > 0 && <Pasted at={pastedAt} timeZone={timeZone} />}
        </>
      )}
    </div>
  );
}
