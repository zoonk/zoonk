"use client";

import { type EditableText, type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { useRef, useState } from "react";

/** What a person wrote over a line, and what it said when they started. */
export type LineDraft = { started: string; text: string };

/** One screen's drafts, by the line's place. */
export type ScreenDraft = Readonly<Record<string, LineDraft>>;

export const NO_DRAFT: ScreenDraft = {};

export type LineEdit = { path: string[]; screenId: string; text: string; was: string };

export function toLineKey({ path }: Pick<EditableText, "path">): string {
  return path.join("\n");
}

function toTurn(screenId: string, line: EditableText): string {
  return `${screenId}\n${toLineKey(line)}`;
}

function without(draft: ScreenDraft, edits: readonly LineEdit[]): ScreenDraft {
  const live = new Set(edits.map((edit) => toLineKey(edit)));
  return Object.fromEntries(Object.entries(draft).filter(([key]) => !live.has(key)));
}

/** What someone is writing over a lesson's lines, none of it live yet. */
export function useLineDrafts(screens: readonly LessonScreen[]) {
  const [drafts, setDrafts] = useState<Readonly<Record<string, ScreenDraft>>>({});
  /** How often each line was written, so an answer knows whether its line moved on. */
  const turns = useRef(new Map<string, number>());

  const countTurn = (key: string) => turns.current.set(key, (turns.current.get(key) ?? 0) + 1);

  function write(screenId: string, line: EditableText, text: string) {
    const key = toLineKey(line);
    countTurn(toTurn(screenId, line));

    setDrafts((current) => {
      const draft = current[screenId] ?? NO_DRAFT;
      const started = draft[key]?.started ?? line.text;
      return { ...current, [screenId]: { ...draft, [key]: { started, text } } };
    });
  }

  /** Asked before the wait: the answer only takes the place of the very text it was asked for. */
  function waitFor(screenId: string, line: EditableText) {
    const turn = turns.current.get(toTurn(screenId, line));

    return (text: string): boolean => {
      const isCurrent = turns.current.get(toTurn(screenId, line)) === turn;

      if (isCurrent) {
        write(screenId, line, text);
      }

      return isCurrent;
    };
  }

  function countAll() {
    for (const screen of screens) {
      for (const line of screen.texts) {
        countTurn(toTurn(screen.id, line));
      }
    }
  }

  function discard() {
    countAll();
    setDrafts({});
  }

  /** Lets go of what just went live. */
  function settle(edits: readonly LineEdit[]) {
    setDrafts((current) =>
      Object.fromEntries(
        Object.entries(current).map(([screenId, draft]) => [
          screenId,
          without(
            draft,
            edits.filter((edit) => edit.screenId === screenId),
          ),
        ]),
      ),
    );
  }

  /** Only the lines that read differently now, each with what the page shows as live there. */
  const edits: LineEdit[] = screens.flatMap((screen) =>
    screen.texts.flatMap((line) => {
      const text = drafts[screen.id]?.[toLineKey(line)]?.text.trim();

      return text && text !== line.text
        ? [{ path: line.path, screenId: screen.id, text, was: line.text }]
        : [];
    }),
  );

  return { countAll, discard, drafts, edits, settle, waitFor, write };
}
