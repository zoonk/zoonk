"use client";

import { toActionUrl } from "@zoonk/core/brands/lesson-drafts/action-address";
import { type LessonDraft, MAX_ADDRESS } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { TextField } from "../changes/text-field";
import { TheirChange } from "../changes/their-change";
import { type Theirs } from "./line-field";
import { type Tell } from "./use-problems";

type Action = LessonDraft["action"];

function AddressField({
  onChange,
  problem,
  theirs,
  value,
}: {
  onChange: (url: string) => void;
  problem?: string;
  theirs: Theirs;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();
  const isAddress = toActionUrl(value) !== null;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {t({ description: "Over the address a button opens.", message: "Opens" })}
      </Label>
      <div className="relative">
        <Input
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem ? true : undefined}
          autoCapitalize="none"
          autoComplete="off"
          className="pe-10"
          id={id}
          inputMode="url"
          maxLength={MAX_ADDRESS}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t({
            description: "Example of the page of a company's product that a lesson leads to.",
            message: "yourproduct.com/invoices",
          })}
          spellCheck={false}
          value={value}
        />
        {isAddress && (
          <CheckIcon
            aria-label={t("This opens")}
            className="text-success absolute inset-y-0 inset-e-3 my-auto size-4"
            role="img"
          />
        )}
      </div>
      {problem && <FieldError id={`${id}-problem`}>{problem}</FieldError>}
      {theirs && (
        <TheirChange
          onTake={() => {
            onChange(theirs.words);
            theirs.forget();
          }}
          words={theirs.words}
        />
      )}
    </div>
  );
}

/** What the lesson leads to: its last screen's button, and the place it opens. */
export function EndScreen({
  action,
  onChange,
  tell,
  theirsAt,
}: {
  action: Action;
  onChange: (action: Action) => void;
  tell: Tell;
  theirsAt: (...path: string[]) => Theirs;
}) {
  const t = useExtracted();
  const { label, url } = action;
  const theirLabel = theirsAt("action", "label");

  return (
    <div className="flex flex-col gap-6">
      <TextField
        label={t({
          description: "Over the words of the button a lesson ends with.",
          id: "lessonButton",
          message: "Button",
        })}
        maxLength={PAGE_LESSON_LIMITS.buttonWords}
        onChange={(value) => onChange({ ...action, label: value })}
        placeholder={t({
          description: "Example of the button a lesson on sending an invoice ends with.",
          message: "Send my first invoice",
        })}
        problem={tell("action.label")}
        theirs={
          theirLabel && {
            onTake: () => {
              onChange({ ...action, label: theirLabel.words });
              theirLabel.forget();
            },
            words: theirLabel.words,
          }
        }
        value={label}
      />
      <AddressField
        onChange={(value) => onChange({ ...action, url: value })}
        problem={tell("action.url")}
        theirs={theirsAt("action", "url")}
        value={url}
      />
    </div>
  );
}
