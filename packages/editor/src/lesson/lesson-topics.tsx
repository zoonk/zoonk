"use client";

import { type LessonTopic } from "@zoonk/core/brands/courses/get-brand-lesson";
import { useExtracted } from "next-intl";
import { type LessonDraft } from "./draft-schema";
import { EditableLine } from "./editable-line";

/** What review and progress call what the lesson teaches. One other lessons share keeps its name. */
export function LessonTopics({
  canEdit,
  draft,
  language,
  topics,
  update,
}: {
  canEdit: boolean;
  draft: LessonDraft;
  language: string;
  topics: readonly LessonTopic[];
  update: (write: (draft: LessonDraft) => LessonDraft) => void;
}) {
  const t = useExtracted();
  const own = topics.filter(({ isShared }) => !isShared);

  return own.length > 0 && canEdit ? (
    <div className="flex flex-col gap-1.5">
      <p className="text-muted-foreground text-sm">{t("Review calls this lesson’s topic")}</p>
      {own.map(({ id, name }) => {
        const written = draft.topics[id];
        const text = written?.text ?? name;
        const isTheirs = written !== undefined && written.was !== name && text !== name;

        return (
          <EditableLine
            hint={name}
            isChanged={text !== name}
            isMissing={false}
            key={id}
            language={language}
            line={{ role: "title", text }}
            onChange={(next) =>
              update((current) => ({
                ...current,
                topics: {
                  ...current.topics,
                  [id]: { text: next, was: current.topics[id]?.was ?? name },
                },
              }))
            }
            theirs={isTheirs ? name : undefined}
          />
        );
      })}
    </div>
  ) : null;
}
