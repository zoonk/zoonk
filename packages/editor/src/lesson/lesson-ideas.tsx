"use client";

import { type LessonIdea } from "@zoonk/core/brands/courses/get-brand-lesson";
import { MAX_IDEAS } from "@zoonk/core/brands/courses/line-limits";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TheirChange } from "../changes/their-change";
import { type DraftIdea } from "./draft-schema";
import { EditableLine } from "./editable-line";
import { type Missing } from "./layout";
import { LessonWords } from "./lesson-words";
import { useAddWords, useHintWords } from "./use-hint-words";

/** What the lesson teaches: its short names, which people see before it starts, and how it closes. */
export function LessonIdeas({
  canEdit,
  isChanged,
  isTheirs,
  language,
  list,
  missing,
  onChange,
  onTakeTheirs,
  saved,
}: {
  canEdit: boolean;
  /** Once they change, each needs its short name, which older lessons may lack. */
  isChanged: boolean;
  /** Someone else changed them meanwhile. */
  isTheirs: boolean;
  language: string;
  list: readonly DraftIdea[];
  missing: Missing | null;
  onChange: (list: DraftIdea[]) => void;
  onTakeTheirs: () => void;
  saved: readonly LessonIdea[];
}) {
  const t = useExtracted();
  const hints = useHintWords();
  const words = useAddWords();
  const aboutHint = t("What it covers, before people start (optional)");
  const nameHint = t("Its short name, for the start of the lesson");

  return (
    <div className="flex flex-col items-start gap-3">
      <ul className="flex w-full flex-col gap-5">
        {list.map((idea, index) => {
          const { about, from, key, label, text } = idea;
          const was = from === undefined ? undefined : saved[from];

          const write = (change: Partial<DraftIdea>) =>
            onChange(list.with(index, { ...idea, ...change }));

          const isMissing = (field: string) =>
            missing?.kind === "text" && missing.path[0] === key && missing.path[1] === field;

          return (
            <li className="flex min-w-0 flex-col gap-1.5 wrap-anywhere" key={key}>
              {canEdit ? (
                <>
                  {(label !== "" || isChanged) && (
                    <div className="font-medium">
                      <EditableLine
                        hint={nameHint}
                        isChanged={label !== was?.label}
                        isMissing={isMissing("label")}
                        language={language}
                        line={{ role: "title", text: label }}
                        onChange={(next) => write({ label: next })}
                        tools={
                          list.length > 1
                            ? { onDelete: () => onChange(list.toSpliced(index, 1)) }
                            : undefined
                        }
                      />
                    </div>
                  )}
                  <EditableLine
                    hint={hints.takeaway}
                    isChanged={text !== was?.text}
                    isMissing={isMissing("text")}
                    language={language}
                    line={{ role: "text", text }}
                    onChange={(next) => write({ text: next })}
                  />
                  {(about !== "" || isChanged) && (
                    <div className="text-muted-foreground text-sm leading-6">
                      <EditableLine
                        hint={aboutHint}
                        isChanged={about !== (was?.about ?? "")}
                        isMissing={false}
                        language={language}
                        line={{ role: "note", text: about }}
                        onChange={(next) => write({ about: next })}
                      />
                    </div>
                  )}
                </>
              ) : (
                <>
                  <span className="font-medium">{label}</span>
                  <LessonWords as="text" language={language} text={text} />
                  {about && <span className="text-muted-foreground text-sm">{about}</span>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {canEdit && list.length < Math.max(MAX_IDEAS, saved.length) && (
        <Button
          className="text-muted-foreground"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() =>
            onChange([...list, { about: "", key: crypto.randomUUID(), label: "", text: "" }])
          }
          variant="ghost"
        >
          {words.takeaway}
        </Button>
      )}
      {isTheirs && (
        <div className="w-full">
          <TheirChange onTake={onTakeTheirs} />
        </div>
      )}
    </div>
  );
}
