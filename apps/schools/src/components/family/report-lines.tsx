"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { useFormatter } from "next-intl";

export function SubjectName({ name, subjectKey }: { name: string; subjectKey: string }) {
  return (
    <span className="text-muted-foreground flex items-center gap-2 text-sm">
      <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
      {name}
    </span>
  );
}

/** What each teacher wrote, over its subject's own mark. */
export function ReportLines({
  lines,
}: {
  lines: readonly { language: string; subject: string; subjectKey: string; words: string }[];
}) {
  return (
    <ul className="flex flex-col gap-7">
      {lines.map(({ language, subject, subjectKey, words }) => (
        <li className="flex flex-col gap-2" key={subjectKey}>
          <p
            className="text-lg leading-snug font-medium wrap-anywhere whitespace-pre-line"
            dir={getTextDirection(language)}
            lang={language}
          >
            {words}
          </p>
          <SubjectName name={subject} subjectKey={subjectKey} />
        </li>
      ))}
    </ul>
  );
}

const IDEA_MINUTES = 5;

/** One thing to do at home tonight, with how long it takes. */
export function HomeIdea({ language, words }: { language: string; words: string }) {
  const format = useFormatter();

  return (
    <div
      className="bg-muted/60 flex flex-col gap-4 rounded-2xl p-5"
      dir={getTextDirection(language)}
      lang={language}
    >
      <p className="text-lg leading-snug font-medium wrap-anywhere">{words}</p>
      <span className="text-muted-foreground font-mono text-sm">
        {format.number(IDEA_MINUTES, { style: "unit", unit: "minute" })}
      </span>
    </div>
  );
}
