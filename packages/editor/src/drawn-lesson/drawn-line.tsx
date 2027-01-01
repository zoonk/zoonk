"use client";

import { type DrawnLine as Line } from "@zoonk/core/library/drawings/drawn-lines";
import { useExtracted } from "next-intl";
import { EditableLine } from "../lesson/editable-line";
import { LessonWords } from "../lesson/lesson-words";
import { sayLine } from "./drawn-draft";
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
  const t = useExtracted();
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
        <p className="text-destructive-text mt-3 text-sm" role="alert">
          {t({
            description:
              "Under a line of a lesson whose number somebody changed. The lesson's picture is drawn for the old one. “Ask for a change” is a button on the same page, which has our AI draw it again.",
            message:
              "The picture still shows {number}. Ask for a change, and it’s drawn again for the new number.",
            values: { number: problem.number },
          })}
        </p>
      )}
    </div>
  );
}
