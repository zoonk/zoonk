import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import {
  type Edit,
  type JsonValue,
  readAt,
  readList,
  readText,
  writeAt,
  writeList,
} from "./content-paths";
import { type Block, type Rows, isBlank } from "./layout";
import {
  type Fields,
  NEW_ID,
  line,
  lineWhenThere,
  toChoices,
  toLine,
  toRows,
} from "./layout-parts";

const MAX_HINTS = 3;

function sortCards(content: JsonObject, group: JsonObject): Rows {
  const cards = toRows({
    add: "card",
    content,
    lines: (at) => [
      toLine(content, [...at, "text"], "card"),
      toLine(content, [...at, "why"], "cardReason", { role: "note" }),
    ],
    make: { groupId: group.id ?? "", id: NEW_ID, text: "", why: "" },
    min: 1,
    path: ["fields", "items"],
    where: (row) => isJsonObject(row) && row.groupId === group.id,
  });

  return { ...cards, key: `${cards.key}.${typeof group.id === "string" ? group.id : ""}` };
}

/** A new group comes with its first card, since an empty group can't be played. */
function addGroup(content: JsonObject): JsonObject {
  const id = crypto.randomUUID();

  return writeList(["fields", "items"], (items) => [
    ...items,
    { groupId: id, id: crypto.randomUUID(), text: "", why: "" },
  ])(
    writeList(["fields", "groups"], (groups) => [...groups, { id, label: "", rule: "" }])(content),
  );
}

function removeGroup(group: JsonValue): Edit {
  const isIn = (row: JsonValue, key: string) =>
    isJsonObject(row) && isJsonObject(group) && row[key] === group.id;

  return (content) =>
    writeList(["fields", "items"], (items) => items.filter((item) => !isIn(item, "groupId")))(
      writeList(["fields", "groups"], (groups) => groups.filter((row) => !isIn(row, "id")))(
        content,
      ),
    );
}

const ACTIVITY_FIELDS: Partial<Record<string, Fields>> = {
  categorize: (content) => {
    const path = ["fields", "groups"];
    const groups = readList(content, path);

    const rows = toRows({
      add: "group",
      content,
      inner: (group) => sortCards(content, group),
      lines: (at) => [
        toLine(content, [...at, "label"], "group", { role: "title" }),
        toLine(content, [...at, "rule"], "groupRule", { role: "note" }),
      ],
      make: {},
      min: 2,
      path,
    });

    return [
      ...lineWhenThere(content, ["fields", "excerpt"], "context", { isOptional: true }),
      {
        kind: "rows",
        ...rows,
        add: { apply: addGroup, words: "group" },
        rows: rows.rows.map((row, index) => ({
          ...row,
          remove: row.remove && groups[index] !== undefined ? removeGroup(groups[index]) : null,
        })),
      },
    ];
  },
  findError: (content) => [
    line(content, ["fields", "problem"], "problem"),
    {
      kind: "rows",
      ...toRows({
        add: "step",
        content,
        isOrdered: true,
        lines: (at) => [toLine(content, [...at, "text"], "step")],
        make: { id: NEW_ID, text: "" },
        mark: (row) => {
          const id = isJsonObject(row) && typeof row.id === "string" ? row.id : "";

          return {
            isOn: readAt(content, ["fields", "errorStepId"]) === id,
            of: "mistake",
            toggle: writeAt(["fields", "errorStepId"], id),
          };
        },
        marks: "one",
        min: 3,
        path: ["fields", "steps"],
      }),
    },
    line(content, ["fields", "why"], "errorReason"),
    line(content, ["fields", "correction"], "correction"),
  ],
  matchPairs: (content) => [
    {
      kind: "rows",
      ...toRows({
        add: "pair",
        content,
        lines: (at) => [
          toLine(content, [...at, "left"], "card"),
          toLine(content, [...at, "right"], "answer"),
          toLine(content, [...at, "why"], "cardReason", { isOptional: true, role: "note" }),
        ],
        make: { id: NEW_ID, left: "", right: "" },
        min: 2,
        path: ["fields", "pairs"],
      }),
    },
  ],
  processOrder: (content) => [
    {
      kind: "rows",
      ...toRows({
        add: "step",
        content,
        isOrdered: true,
        lines: (at, index) => {
          const reason = toLine(content, [...at, "why"], "stepReason", {
            isOptional: index === 0,
            role: "note",
          });

          // Nothing comes before the first step, unless it was further down.
          return [
            toLine(content, [...at, "text"], "step"),
            { ...reason, isHidden: index === 0 && isBlank(reason) },
          ];
        },
        make: { id: NEW_ID, text: "", why: "" },
        min: 3,
        path: ["fields", "steps"],
      }),
    },
  ],
};

/** What someone reads after an activity, or the question it ends on. */
function activityCheck(content: JsonObject): Block[] {
  const check = isJsonObject(content.check) ? content.check : {};

  if (check.kind === "choice") {
    return [
      line(content, ["check", "question"], "question"),
      toChoices({ content, path: ["check", "options"] }),
    ];
  }

  return [
    ...(check.kind === "numeric" ? [line(content, ["check", "question"], "question")] : []),
    line(content, ["check", "explanation"], "reveal"),
  ];
}

function activityHelp(content: JsonObject): Block[] {
  if (!isJsonObject(content.practice)) {
    return [];
  }

  const path = ["practice", "hints"];

  return [
    line(content, ["practice", "bridge", "title"], "title"),
    line(content, ["practice", "bridge", "text"], "explain"),
    {
      kind: "rows",
      ...toRows({
        add: "hint",
        content,
        lines: (at) => [toLine(content, [...at, "text"], "firstHint")],
        make: { text: "" },
        max: MAX_HINTS,
        min: 0,
        path,
      }),
    },
  ];
}

/** An activity's words. How a simulation or a drawing works is computed, so that part stays. */
export function readActivityBlocks(content: JsonObject): Block[] {
  return [
    line(content, ["prompt"], "prompt"),
    ...(ACTIVITY_FIELDS[readText(content, ["template"])]?.(content) ?? []),
    ...activityCheck(content),
    ...activityHelp(content),
  ];
}
