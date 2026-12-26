import { isSourceReadStatus } from "@zoonk/core/library/sources/source-read-status";
import { isJsonObject } from "@zoonk/utils/json";
import { type StartAttachment } from "./material-goal";

/** What a tab can keep of a box's material: not a file still on its way, nor one refused whole. */
export function toSavedItems(items: readonly StartAttachment[]): StartAttachment[] {
  return items
    .filter((item) => !item.adding && !item.overBound)
    .map(({ held, id, kind, readStatus, text, title, url }) => ({
      held,
      id,
      kind,
      readStatus,
      text,
      title,
      url,
    }));
}

export function isSavedItem(value: unknown): value is StartAttachment {
  return (
    isJsonObject(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    isSourceReadStatus(value.readStatus) &&
    (!value.held || typeof value.text === "string" || typeof value.url === "string")
  );
}
