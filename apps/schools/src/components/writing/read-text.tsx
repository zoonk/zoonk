"use client";

import { getTimeOfDay } from "@/lib/school-clock";
import { findChanged } from "@zoonk/core/schools/writing/find-changed";
import { type Span } from "@zoonk/core/schools/writing/writing-points";
import { type WritingToCheck } from "@zoonk/core/schools/writing/writing-to-check";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { ClipboardPasteIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TeacherWords } from "../work/teacher-words";
import { CHANGED_CLASS, type Mark, MarkedText } from "./marked-text";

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

/** A student's text with the passage the point on screen is about, and the versions before it. */
export function ReadText({
  files,
  onSelect,
  passage,
  text,
  timeZone,
  writing: { earlier, pastedAt },
}: {
  /** The photo of the page, when there's one. */
  files: React.ReactNode;
  /** Words picked in the text, for the point that's open. */
  onSelect?: (span: Span) => void;
  passage: Pick<Mark, "id" | "label" | "span"> | null;
  text: string;
  timeZone: string;
  writing: WritingToCheck;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [shownId, setShownId] = useState<string | null>(null);
  const before = earlier.find(({ id }) => id === shownId) ?? null;
  const last = earlier.at(-1);
  const changed = last ? findChanged({ before: last.text, language: locale, text }) : [];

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
          {!before && changed.length > 0 && (
            <span aria-hidden="true" className={cn("ms-2 self-center text-sm", CHANGED_CLASS)}>
              {t({
                description:
                  "[text] What a student's text says that its version before didn't, or said another way.",
                message: "Changed",
              })}
            </span>
          )}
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
              changed={changed}
              marks={passage ? [{ ...passage, tone: "pointed" }] : []}
              onSelect={onSelect}
              openId={null}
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
