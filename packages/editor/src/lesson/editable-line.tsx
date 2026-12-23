"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { ArrowDownIcon, ArrowUpIcon, BoldIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { TheirChange } from "../changes/their-change";
import { AskForChange, type LinePlace } from "./ask-for-change";
import { type Line, isTooLong } from "./layout";
import { LessonWords, MarkedWords } from "./lesson-words";
import { type LineMarks, MarkActions } from "./line-marks";
import { useBoldField } from "./use-bold-field";

/** What can be done with the row a line starts, such as an answer or a step. */
export type RowTools = { onDelete?: () => void; onDown?: () => void; onUp?: () => void };

type Ask = { onAsk: React.ComponentProps<typeof AskForChange>["onAsk"]; place: LinePlace };

type LineProps = {
  /** Has our AI write the line again; not for one that was empty when they opened it. */
  ask?: Ask;
  hint: string;
  language: string;
  line: Pick<Line, "role" | "text">;
  /** For the one text of a screen that can have them. */
  marks?: LineMarks;
  onChange: (text: string) => void;
  tools?: RowTools;
};

function RowActions({ onDelete, onDown, onUp }: RowTools) {
  const t = useExtracted();

  return (
    <>
      {(onUp ?? onDown) && (
        <>
          <Button
            aria-label={t("Move up")}
            disabled={!onUp}
            focusableWhenDisabled
            onClick={onUp}
            size="icon-lg"
            variant="outline"
          >
            <ArrowUpIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label={t("Move down")}
            disabled={!onDown}
            focusableWhenDisabled
            onClick={onDown}
            size="icon-lg"
            variant="outline"
          >
            <ArrowDownIcon aria-hidden="true" />
          </Button>
        </>
      )}
      {onDelete && (
        <Button aria-label={t("Delete")} onClick={onDelete} size="icon-lg" variant="outline">
          <Trash2Icon aria-hidden="true" />
        </Button>
      )}
    </>
  );
}

/**
 * Closing a line takes its tools away and moves what's under it. A press that closes it on its way
 * down would then land beside what it was meant for, so the line stays open until it's let go.
 */
function useLeaveAfterPress(onLeave: () => void): () => void {
  const isPressed = useRef(false);
  const isLeaving = useRef(false);
  const leave = useEffectEvent(onLeave);

  useEffect(() => {
    const press = () => {
      isPressed.current = true;
    };

    const release = () => {
      isPressed.current = false;

      if (isLeaving.current) {
        // After the click this press ends in.
        setTimeout(() => leave(), 0);
      }
    };

    document.addEventListener("mousedown", press, true);
    document.addEventListener("mouseup", release, true);

    return () => {
      document.removeEventListener("mousedown", press, true);
      document.removeEventListener("mouseup", release, true);
    };
  }, []);

  return () => {
    isLeaving.current = isPressed.current;

    if (!isPressed.current) {
      onLeave();
    }
  };
}

function OpenLine({
  ask,
  before,
  hint,
  language,
  line: { role, text },
  marks,
  onChange,
  onClose,
  tools,
}: LineProps & {
  /** What it said when they opened it. */
  before: string;
  onClose: () => void;
}) {
  const t = useExtracted();
  const leave = useLeaveAfterPress(onClose);

  const { isBold, pickedText, ref, save, toggle } = useBoldField({
    language,
    onChange,
    value: text,
  });

  // A title is drawn heavy already, so bold inside it wouldn't show.
  const canBold = role !== "title";

  return (
    <div
      className="flex flex-col gap-4"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          leave();
        }
      }}
    >
      <div
        aria-label={hint}
        aria-multiline="true"
        className={cn(
          "min-h-control ring-ring bg-background -mx-2 -my-2 rounded-lg px-2 py-2 text-pretty whitespace-pre-wrap ring-2 outline-none",
          text === "" &&
            "before:text-muted-foreground before:pointer-events-none before:float-left before:h-0 before:content-[attr(data-hint)]",
        )}
        contentEditable="plaintext-only"
        data-hint={hint}
        onInput={(event) => save(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onChange(before);
            onClose();
          } else if (canBold && (event.metaKey || event.ctrlKey) && event.key === "b") {
            event.preventDefault();
            toggle();
          }
        }}
        ref={ref}
        role="textbox"
        tabIndex={0}
      />
      <div className="flex flex-wrap items-start gap-2 pb-2 empty:hidden">
        {canBold && (
          <Button
            aria-label={t({ description: "Makes the selected words bold.", message: "Bold" })}
            aria-pressed={isBold}
            className="aria-pressed:bg-muted"
            onClick={toggle}
            // Keeps what's selected in the line.
            onMouseDown={(event) => event.preventDefault()}
            size="icon-lg"
            variant="outline"
          >
            <BoldIcon aria-hidden="true" />
          </Button>
        )}
        {marks && <MarkActions marks={marks} onClose={onClose} picked={pickedText} text={text} />}
        {tools && <RowActions {...tools} />}
        {/* Not once they type in an empty line: it would move the page under them. */}
        {ask && before.trim() !== "" && (
          <div className="min-w-0 flex-1 basis-52">
            <AskForChange line={text} onAsk={ask.onAsk} place={ask.place} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A line reads as it does in the lesson until someone picks it. Then it's typed over in place, or
 * they say what to change and get it back rewritten, to read and type over like their own. An empty
 * one says what goes there.
 */
export function EditableLine({
  id,
  isChanged,
  isMissing,
  theirs,
  was,
  ...edit
}: LineProps & {
  id?: string;
  isChanged: boolean;
  /** It kept the lesson from being published. */
  isMissing: boolean;
  /** What someone else wrote here meanwhile. */
  theirs?: string;
  /** What it says live, which may be as long as it is. */
  was?: string;
}) {
  const t = useExtracted();
  const wordsId = useId();
  const [before, setBefore] = useState<string | null>(null);
  const { hint, language, line, marks, onChange } = edit;
  const isEmpty = line.text.trim() === "";
  const isLong = isTooLong(line.text, was);

  return (
    <div data-line="" data-missing={isMissing || undefined} id={id}>
      {before === null ? (
        <div className="relative">
          <button
            aria-describedby={isEmpty ? undefined : wordsId}
            aria-label={isEmpty ? hint : t("Change this line")}
            className={cn(
              "min-h-control focus-visible:ring-ring/50 absolute -inset-2 cursor-text rounded-lg outline-none focus-visible:ring-[3px]",
              // The fill stops short of the press area, so two lines close together don't overlap.
              "hover:before:bg-muted before:absolute before:inset-x-0 before:inset-y-1 before:rounded-md",
              isChanged && !isEmpty && "before:bg-selected-tint hover:before:bg-selected-tint",
              (isMissing || isLong) && "ring-destructive ring-1",
            )}
            onClick={() => setBefore(line.text)}
            type="button"
          />
          <div className="pointer-events-none relative" id={wordsId}>
            {isEmpty && <span className="text-muted-foreground font-normal">{hint}</span>}
            {!isEmpty &&
              (marks ? (
                <MarkedWords language={language} marks={marks} text={line.text} />
              ) : (
                <LessonWords as={line.role} language={language} text={line.text} />
              ))}
          </div>
        </div>
      ) : (
        <OpenLine {...edit} before={before} onClose={() => setBefore(null)} />
      )}
      {isLong && (
        <p className="text-destructive-text mt-3 text-sm" role="alert">
          {t("That’s too long to read on a phone. Move some of it to a new screen.")}
        </p>
      )}
      {isMissing && !isLong && (
        <p className="text-destructive-text mt-3 text-sm" role="alert">
          {t("Fill this in.")}
        </p>
      )}
      {theirs !== undefined && (
        <div className="mt-4">
          <TheirChange onTake={() => onChange(theirs)} words={withoutBold(theirs)} />
        </div>
      )}
    </div>
  );
}
