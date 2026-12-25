import { isJsonObject } from "@zoonk/utils/json";
import { type PartNames, renameList, renameText } from "./rename-stored-names";

type Names = ReadonlyMap<string, string>;

const MOCK_NAME_KEYS = new Set([
  "area",
  "movedTopics",
  "name",
  "part",
  "scoringName",
  "subject",
  "tools",
  "unpicked",
]);

const LISTENING_KEYS = new Set(["task"]);
const PLAN_CHANGE_NAME_KEYS = new Set(["area", "areas", "group", "name", "subjects"]);

const SETTING_NAME_KEYS = new Set([
  "area",
  "examSubjects",
  "focusAreas",
  "group",
  "pastBasicsAreas",
  "reducedAreas",
  "skippedAreas",
  "subjects",
]);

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

/** A part stored before it had its own name was scored by the one it had then. */
function renameSatPart(part: unknown, names: PartNames): unknown {
  const before = renameNamedValues(part, names.names, MOCK_NAME_KEYS);
  const after = renameWrittenPart(part, names);

  return isJsonObject(before) && isJsonObject(after) && before.name !== after.name
    ? { scoringName: before.name, ...after }
    : after;
}

function renameWrittenPart(part: unknown, { names, written }: PartNames): unknown {
  const renamed = renameNamedValues(part, names, MOCK_NAME_KEYS);

  if (!isJsonObject(part) || !isJsonObject(renamed) || typeof part.name !== "string") {
    return renamed;
  }

  const name = written.get(part.name);
  return name ? { ...renamed, name } : renamed;
}

/** A written part sat on its own clock has no objective questions; one that shares it has no section. */
function isWrittenSection(section: unknown): boolean {
  return (
    isJsonObject(section) &&
    section.questions === 0 &&
    Array.isArray(section.essays) &&
    section.essays.length > 0
  );
}

/** A mock names sections, subjects, parts, tasks and topics all through its snapshot, marking and result. */
export function renameMockNames(value: unknown, names: PartNames): unknown {
  const renamed = renameNamedValues(value, names.names, MOCK_NAME_KEYS);

  if (!isJsonObject(value) || !isJsonObject(renamed)) {
    return renamed;
  }

  const { points, sections, writtenParts } = value;

  return {
    ...renamed,
    ...(Array.isArray(sections) && {
      sections: sections.map((section: unknown) =>
        isWrittenSection(section)
          ? renameWrittenPart(section, names)
          : renameNamedValues(section, names.names, MOCK_NAME_KEYS),
      ),
    }),
    ...(Array.isArray(writtenParts) && {
      writtenParts: writtenParts.map((part: unknown) => renameSatPart(part, names)),
    }),
    ...(isJsonObject(points) &&
      isJsonObject(renamed.points) &&
      Array.isArray(points.written) && {
        points: {
          ...renamed.points,
          written: points.written.map((part: unknown) => renameWrittenPart(part, names)),
        },
      }),
  };
}

/** A plan change names the areas, parts and picks it changed or would change, which later focus and start checks compare by name. */
export function renamePlanChangeNames(payload: unknown, names: Names): unknown {
  return renameNamedValues(payload, names, PLAN_CHANGE_NAME_KEYS);
}

/** A plan's settings with its picks and its focused, skipped and reduced areas renamed. */
export function renameSettingNames(settings: unknown, names: Names): unknown {
  return renameNamedValues(settings, names, SETTING_NAME_KEYS);
}
