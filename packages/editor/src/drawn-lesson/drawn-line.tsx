"use client";

import { type DrawnLine as Line } from "@zoonk/core/library/drawings/drawn-lines";
import { useExtracted } from "next-intl";
import { EditableLine } from "../lesson/editable-line";
import { LessonWords } from "../lesson/lesson-words";
import { sayLine } from "./drawn-draft";
import { NumberLeft } from "./number-left";
import { type useDrawnDraft } from "./use-drawn-draft";

export type Written = ReturnType<typeof useDrawnDraft>;

function useHints(): Record<Line["role"], string> {
  const t = useExtracted();

  return {
    button: t("What the button says"),
    label: t("One or two words"),
    miss: t("What came out"),
    question: t("What to do"),
    right: t("What came out"),
    text: t("What it says"),
    title: t("Title"),
    why: t("Why"),
  };
}

/** One thing a screen says, as it reads there, changed where it is. */
export function DrawnLine({
  canEdit,
  language,
  line,
  written: { draft, problems, update },
}: {
  canEdit: boolean;
  language: string;
  line: Line;
  written: Written;
}) {
  const hints = useHints();
  const { at, role } = line;
  const edit = draft.said[at];
  const text = edit?.text ?? line.text;
  const problem = problems.get(at);
  const as = role === "text" || role === "why" ? ("text" as const) : ("title" as const);

  if (!canEdit) {
    return <LessonWords as={as} language={language} text={text} />;
  }

  return (
    <div data-problem={problem && ""}>
      <EditableLine
        hint={hints[role]}
        isChanged={edit !== undefined}
        isMissing={problem?.kind === "empty"}
        language={language}
        line={{ role: as, text }}
        onChange={(next) => update((now) => sayLine(now, line, next))}
        theirs={edit && edit.was !== line.text ? line.text : undefined}
        was={line.text}
      />
      {problem?.kind === "number" && (
        <div className="mt-3">
          <NumberLeft number={problem.number} />
        </div>
      )}
    </div>
  );
}
