"use client";

import { Face } from "@/components/class/face";
import { type SeenCouncil } from "@zoonk/core/schools/marks/council";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getPassShare, isMarked, toShare } from "@zoonk/core/schools/places/scale-values";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useMarkText } from "./mark-text";

type Student = SeenCouncil["students"][number];

/** Each subject's year against the line to pass. Under it, the number is bold and the bar stops short of it. */
export function SubjectBars({ languages, student }: { languages: string[]; student: Student }) {
  const locale = useAppLocale();
  const toText = useMarkText();
  const { scale } = student;

  if (!isMarked(scale)) {
    return null;
  }

  const line = getPassShare(scale);

  return (
    <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3.5">
      {student.subjects.map(({ id, name, value }) => {
        const share = value === null ? 0 : toShare({ scale, value });
        const isUnder = line !== null && share < line;

        return (
          <li className="contents text-sm" key={id}>
            <span className={cn("max-w-36 truncate sm:max-w-52", isUnder && "font-semibold")}>
              {readName({ language: locale, languages, name })}
            </span>
            <span aria-hidden="true" className="bg-muted relative h-2.5 rounded-sm">
              <span
                className={cn(
                  "absolute inset-y-0 inset-s-0 rounded-sm",
                  isUnder ? "bg-warning" : "bg-success",
                )}
                style={{ width: `${share * 100}%` }}
              />
              {line !== null && (
                <span
                  className="bg-foreground absolute -inset-y-1 w-0.5"
                  style={{ insetInlineStart: `${line * 100}%` }}
                />
              )}
            </span>
            <span className={cn("text-end font-mono tabular-nums", isUnder && "font-semibold")}>
              {toText(scale, value === null ? null : (toKey(scale, value) ?? value))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** A level goes by its key, and a number by itself. */
function toKey(scale: Student["scale"], value: number): string | null {
  return scale?.kind === "levels"
    ? (scale.levels.find((level) => level.value === value)?.key ?? null)
    : null;
}

/** What each teacher saw: their own words, or how far the marks moved since the year began. */
export function TeachersSaw({ languages, student }: { languages: string[]; student: Student }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toText = useMarkText();
  const { scale } = student;

  const said = (value: number) => toText(scale, toKey(scale, value) ?? value);

  const seen = student.subjects.flatMap(({ from, id, name, teacher, to, words }) => {
    const moved =
      from !== null && to !== null
        ? t({
            description:
              "How a student's marks moved from the first term to the last, such as 'From 4.1 to 5.4'.",
            message: "From {first} to {last}",
            values: { first: said(from), last: said(to) },
          })
        : null;

    const subject = readName({ language: locale, languages, name });
    const text = words ?? moved;

    // The bars above already say how a subject nobody teaches yet went.
    return text && teacher ? [{ from: `${teacher} · ${subject}`, id, teacher, text }] : [];
  });

  if (seen.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("What the teachers saw")}</PageSectionTitle>
      <ListGroup>
        {seen.map(({ from, id, teacher, text }) => (
          <ListRow key={id}>
            <ListRowLeading>
              <Face
                initials={teacher
                  .split(/\s+/u)
                  .flatMap((word) => word.at(0) ?? [])
                  .slice(0, 2)
                  .join("")}
              />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className="font-normal wrap-anywhere whitespace-normal">
                {text}
              </ListRowTitle>
              <ListRowDescription>{from}</ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
