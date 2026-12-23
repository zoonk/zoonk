"use client";

import { type EditableText, type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { EditableLine } from "./editable-line";
import { LessonWords } from "./lesson-words";
import { type ScreenDraft, toLineKey } from "./use-line-drafts";

const ROLE_CLASS: Record<EditableText["role"], string> = {
  answer: "",
  text: "",
  title: "text-section",
};

function AnswerMark({ correct }: { correct: boolean | null }) {
  const t = useExtracted();

  return (
    <span
      aria-label={correct ? t("Right answer") : undefined}
      className={cn(
        "mt-1 grid size-4 shrink-0 place-items-center rounded-full border",
        correct && "border-success bg-success text-background",
      )}
      role={correct ? "img" : undefined}
    >
      {correct && <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />}
    </span>
  );
}

/** What a learner reads after picking that answer. */
function isAboutAnswer({ path, role }: EditableText): boolean {
  return role === "text" && path.includes("options");
}

/** One screen of a lesson: its words where a learner reads them, each one open to change. */
export function ScreenCard({
  canEdit,
  draft,
  language,
  lessonId,
  onAsk,
  onChange,
  screen,
}: {
  canEdit: boolean;
  draft: ScreenDraft;
  language: string;
  lessonId: string;
  onAsk: (line: EditableText) => (text: string) => boolean;
  onChange: (line: EditableText, text: string) => void;
  screen: LessonScreen;
}) {
  const id = useId();

  return (
    <article
      aria-labelledby={id}
      className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border p-5 leading-7 sm:p-7"
      id={screen.id}
      lang={language}
    >
      {screen.texts.map((line, index) => {
        const key = toLineKey(line);

        const words =
          canEdit && line.canEdit ? (
            <EditableLine
              draft={draft[key]}
              language={language}
              line={line}
              onAsk={() => onAsk(line)}
              onChange={(text) => onChange(line, text)}
              place={{ lessonId, path: line.path, screenId: screen.id }}
            />
          ) : (
            <LessonWords
              language={language}
              role={line.role}
              text={draft[key]?.text.trim() || line.text}
            />
          );

        return (
          <div
            className={cn(
              "min-w-0 wrap-anywhere",
              ROLE_CLASS[line.role],
              isAboutAnswer(line) && "text-muted-foreground -mt-3 ps-6.5 text-sm leading-6",
            )}
            id={index === 0 ? id : undefined}
            key={key}
          >
            {line.role === "answer" ? (
              <span className="flex items-start gap-2.5">
                <AnswerMark correct={line.correct} />
                <span className="min-w-0 flex-1">{words}</span>
              </span>
            ) : (
              words
            )}
          </div>
        );
      })}
      {screen.picture && (
        // oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized.
        <img
          alt={screen.picture.alt ?? ""}
          className="w-full rounded-xl border"
          src={screen.picture.url}
        />
      )}
    </article>
  );
}
