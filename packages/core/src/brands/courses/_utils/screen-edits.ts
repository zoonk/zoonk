import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { checkScreenContentChange } from "../../../content-fixes/screen-content-rules";
import { type ScreenText, readScreenTexts } from "../../changes/_utils/screen-lines";

/** The content with one text replaced; null when the path leads to no text. */
export function replaceText(content: unknown, path: readonly string[], text: string): unknown {
  const [key, ...rest] = path;

  if (key === undefined) {
    return typeof content === "string" ? text : null;
  }

  if (Array.isArray(content)) {
    const entries: unknown[] = content;
    const next = replaceText(entries[Number(key)], rest, text);

    return next === null
      ? null
      : entries.map((entry, index) => (index === Number(key) ? next : entry));
  }

  if (!isJsonObject(content) || !Object.hasOwn(content, key)) {
    return null;
  }

  const next = replaceText(content[key], rest, text);
  return next === null ? null : { ...content, [key]: next };
}

export type EditableText = ScreenText & {
  /** Someone may write it again. What decides an answer's grading or a drawing stays as it is. */
  canEdit: boolean;
};

/** What a screen says, and which of it a person can rewrite. */
export function readEditableTexts({
  content,
  kind,
}: {
  content: unknown;
  kind: StepKind;
}): EditableText[] {
  return readScreenTexts(content).map((entry) => ({
    ...entry,
    canEdit: checkScreenContentChange({
      after: replaceText(content, entry.path, `${entry.text}.`),
      before: content,
      kind,
    }).ok,
  }));
}
