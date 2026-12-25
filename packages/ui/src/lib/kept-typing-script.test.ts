import { runInThisContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  KEEP_TYPING_ATTRIBUTE,
  KEEP_TYPING_SCRIPT,
  KEPT_PICK,
  KEPT_READOUT_ATTRIBUTE,
} from "./kept-typing-script";

function keyed<Field extends HTMLElement>(field: Field, key: string | null) {
  if (key !== null) {
    field.setAttribute(KEEP_TYPING_ATTRIBUTE, key);
  }

  document.body.append(field);
  return field;
}

function input({
  key,
  type = "text",
  value = "",
}: {
  key: string | null;
  type?: string;
  value?: string;
}) {
  return keyed(Object.assign(document.createElement("input"), { type, value }), key);
}

function textarea(key: string | null, value = "") {
  return keyed(Object.assign(document.createElement("textarea"), { value }), key);
}

function select(key: string, values: string[]) {
  const field = document.createElement("select");
  field.append(...values.map((value) => new Option(value, value)));
  return keyed(field, key);
}

function readoutBox(key: string, values: string[]) {
  const box = document.createElement("span");
  box.setAttribute(KEPT_READOUT_ATTRIBUTE, key);

  for (const value of values) {
    const shown = document.createElement("span");
    shown.dataset.value = value;
    box.append(shown);
  }

  document.body.append(box);
  return box;
}

function shownIn(box: HTMLElement) {
  return [...box.children].map((readout) => !readout.hasAttribute("hidden"));
}

function typeInto(field: Element) {
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function paste(field: Element, text: string) {
  const event = new Event("paste", { bubbles: true });
  field.dispatchEvent(Object.assign(event, { clipboardData: { getData: () => text } }));
}

describe("the keeper of words typed before a field's code arrives", () => {
  beforeEach(() => {
    runInThisContext(KEEP_TYPING_SCRIPT);
  });

  afterEach(() => {
    document.body.replaceChildren();
    globalThis.zoonkKeptTyping = undefined;
  });

  it("keeps the last words typed into each field that opted in, by its key", () => {
    const goal = textarea("goal", "learn");
    const date = input({ key: "date", type: "date", value: "2027-06-01" });

    typeInto(goal);
    goal.value = "learn to cook";
    typeInto(goal);
    typeInto(date);

    expect(globalThis.zoonkKeptTyping?.typed).toStrictEqual(
      new Map([
        ["goal", "learn to cook"],
        ["date", "2027-06-01"],
      ]),
    );
  });

  it("keeps the option picked in a select that opted in", () => {
    const time = select("time", ["30", "45"]);

    time.value = "45";
    typeInto(time);

    expect(globalThis.zoonkKeptTyping?.typed).toStrictEqual(new Map([["time", "45"]]));
  });

  it("ignores a field that didn't opt in and anything that isn't a text field", () => {
    typeInto(input({ key: null, value: "search" }));
    typeInto(keyed(document.createElement("div"), "goal"));

    expect(globalThis.zoonkKeptTyping?.typed.size).toBe(0);
  });

  it("keeps a radio that opted in as picked, whatever its value", () => {
    typeInto(input({ key: "often", type: "radio", value: "weekly" }));

    expect(globalThis.zoonkKeptTyping?.typed).toStrictEqual(new Map([["often", KEPT_PICK]]));
  });

  it("shows the picked option in the readout keyed like its select, and only there", () => {
    const time = readoutBox("time", ["15", "30", "45"]);
    const other = readoutBox("other", ["15", "30"]);
    const picker = select("time", ["15", "30"]);

    picker.value = "30";
    typeInto(picker);

    expect(shownIn(time)).toStrictEqual([false, true, false]);
    expect(shownIn(other)).toStrictEqual([true, true]);
  });

  it("stops keeping a field's words once its code took them", () => {
    const goal = input({ key: "goal", value: "learn" });

    typeInto(goal);
    globalThis.zoonkKeptTyping?.typed.delete("goal");
    globalThis.zoonkKeptTyping?.taken.add("goal");
    goal.value = "learn to cook";
    typeInto(goal);

    expect(globalThis.zoonkKeptTyping?.typed.has("goal")).toBe(false);
  });

  it("keeps each text pasted into a box that opted in, apart from what was typed", () => {
    const goal = textarea("goal", "Coral reefs");

    typeInto(goal);
    paste(goal, "Reefs grow slowly.");
    paste(goal, "They need light.");
    paste(textarea(null), "Not kept");
    paste(input({ key: "name" }), "Not a box");

    expect(globalThis.zoonkKeptTyping?.pasted).toStrictEqual(
      new Map([["goal", ["Reefs grow slowly.", "They need light."]]]),
    );
  });

  it("stops keeping a box's pastes once its code hears them itself", () => {
    const goal = textarea("goal");

    globalThis.zoonkKeptTyping?.taken.add("goal");
    paste(goal, "Reefs grow slowly.");

    expect(globalThis.zoonkKeptTyping?.pasted.size).toBe(0);
  });
});
