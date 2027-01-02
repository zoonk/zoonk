"use client";

import { type WritingTaskContent } from "@zoonk/core/schools/library/writing-task-content";
import { MAX_TEXT, MAX_TEXT_TITLE } from "@zoonk/core/schools/writing/text-to-read-first";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { PencilIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Choices } from "../app/choices";
import { TextFirst } from "./text-first";

type GivenFirst = WritingTaskContent["texts"][number];

function TextFields({
  onChange,
  text: { text, title },
}: {
  onChange: (change: Partial<GivenFirst>) => void;
  text: GivenFirst;
}) {
  const t = useExtracted();

  return (
    <>
      <Input
        aria-label={t("Title")}
        className="font-medium"
        maxLength={MAX_TEXT_TITLE}
        onChange={(event) => onChange({ title: event.target.value })}
        value={title}
      />
      <Textarea
        aria-label={t({
          description: "[reading-passage] The words of a text a class reads before writing.",
          message: "Text",
        })}
        className="min-h-48 text-base leading-7"
        maxLength={MAX_TEXT}
        onChange={(event) => onChange({ text: event.target.value })}
        value={text}
      />
    </>
  );
}

function OneText({
  onChange,
  onRemove,
  text,
}: {
  onChange: (change: Partial<GivenFirst>) => void;
  onRemove: () => void;
  text: GivenFirst;
}) {
  const t = useExtracted();
  // One just added has nothing to show yet.
  const [isChanging, setIsChanging] = useState(text.text === "");

  const remove = (
    <Button
      aria-label={t({
        description: "Takes a text out of what a class reads first.",
        message: "Remove {title}",
        values: { title: text.title },
      })}
      edge="end"
      onClick={onRemove}
      size="icon-lg"
      variant="ghost"
    >
      <XIcon aria-hidden="true" />
    </Button>
  );

  if (isChanging) {
    return (
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <TextFields onChange={onChange} text={text} />
        </div>
        {remove}
      </div>
    );
  }

  return (
    <TextFirst
      actions={
        <div className="-me-2 -mt-2 flex shrink-0">
          {/* Somebody else's words have their name under them, so they stay as they wrote them. */}
          {text.textId === null && (
            <Button
              aria-label={t({
                description: "[button] Lets a teacher rewrite a text a class reads first.",
                message: "Change {title}",
                values: { title: text.title },
              })}
              onClick={() => setIsChanging(true)}
              size="icon-lg"
              variant="ghost"
            >
              <PencilIcon aria-hidden="true" />
            </Button>
          )}
          {remove}
        </div>
      }
      linksToSource
      text={text}
    />
  );
}

/** What the class reads before it writes, for its teacher to change or take out. */
export function TextsFirstFields({
  onChange,
  texts,
}: {
  onChange: (texts: GivenFirst[]) => void;
  texts: readonly GivenFirst[];
}) {
  const t = useExtracted();

  if (texts.length === 0) {
    return null;
  }

  return (
    <Choices
      label={t({ description: "Texts a student reads before they write.", message: "Read first" })}
    >
      <div className="flex w-full flex-col gap-3">
        {texts.map((text, index) => (
          <OneText
            // oxlint-disable-next-line react/no-array-index-key -- Its title is what's being typed.
            key={index}
            onChange={(change) =>
              onChange(texts.map((one, at) => (at === index ? { ...one, ...change } : one)))
            }
            onRemove={() => onChange(texts.filter((_, at) => at !== index))}
            text={text}
          />
        ))}
      </div>
    </Choices>
  );
}
