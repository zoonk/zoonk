"use client";

import { getTextDirection } from "@zoonk/utils/text-direction";
import { SubjectPicture } from "../look/picture";

function SubjectName({ name, subjectKey }: { name: string; subjectKey: string }) {
  return (
    <span className="text-muted-foreground flex items-center gap-2 text-sm">
      <SubjectPicture className="size-6 shrink-0" subjectKey={subjectKey} />
      {name}
    </span>
  );
}

/** What each teacher wrote, over its subject's picture. */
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
