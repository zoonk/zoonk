import { isJsonObject } from "@zoonk/utils/json";
import { renameList, renameText } from "./rename-stored-names";

type Names = ReadonlyMap<string, string>;

const MOCK_NAME_KEYS = new Set([
  "area",
  "movedTopics",
  "name",
  "part",
  "subject",
  "tools",
  "unpicked",
]);

const LISTENING_KEYS = new Set(["task"]);
const PLAN_CHANGE_NAME_KEYS = new Set(["area", "areas", "group", "name", "subjects"]);

/** Renames each name stored under `keys` wherever it sits, so a record's names move together. */
export function renameNamedValues(
  value: unknown,
  names: Names,
  keys: ReadonlySet<string>,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => renameNamedValues(item, names, keys));
  }

  if (!isJsonObject(value)) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      if (keys.has(key) && typeof child === "string") {
        return [key, renameText(child, names)];
      }

      return [
        key,
        keys.has(key) && Array.isArray(child) && child.every((item) => typeof item === "string")
          ? renameList(child, names)
          : renameNamedValues(child, names, keys),
      ];
    }),
  );
}

/** A listening set is found by the task its recording answers, so the task moves with the exam's words. */
export function renameListeningTask(content: unknown, names: Names): unknown {
  return renameNamedValues(content, names, LISTENING_KEYS);
}

/** A mock names sections, subjects, parts, tasks and topics all through its snapshot, marking and result. */
export function renameMockNames(value: unknown, names: Names): unknown {
  return renameNamedValues(value, names, MOCK_NAME_KEYS);
}

/** A plan change names the areas, parts and picks it changed or would change, which later focus and start checks compare by name. */
export function renamePlanChangeNames(payload: unknown, names: Names): unknown {
  return renameNamedValues(payload, names, PLAN_CHANGE_NAME_KEYS);
}
