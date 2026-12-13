import { runInThisContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  KEEP_TYPING_ATTRIBUTE,
  KEEP_TYPING_SCRIPT,
  KEPT_PICK,
  KEPT_READOUT_ATTRIBUTE,
} from "./kept-typing-script";

class TextField {
  value: string;
  readonly key: string | null;
  readonly type: string;

  constructor(value: string, key: string | null, type = "text") {
    this.value = value;
    this.key = key;
    this.type = type;
  }

  getAttribute(name: string) {
    return name === KEEP_TYPING_ATTRIBUTE ? this.key : null;
  }
}

const TextArea = {
  [Symbol.hasInstance]: (field: unknown) => field instanceof TextField && field.type === "textarea",
};

const selects = new WeakSet<object>();

const Select = {
  [Symbol.hasInstance]: (field: unknown) =>
    typeof field === "object" && field !== null && selects.has(field),
};

function select(value: string, key: string) {
  const field = {
    getAttribute: (name: string) => (name === KEEP_TYPING_ATTRIBUTE ? key : null),
    value,
  };

  selects.add(field);
  return field;
}

type Listener = (event: {
  clipboardData?: { getData: (format: string) => string };
  target: unknown;
}) => void;

function readoutBox(key: string, values: string[]) {
  const box = document.createElement("span");
  box.setAttribute(KEPT_READOUT_ATTRIBUTE, key);

  for (const value of values) {
    const shown = document.createElement("span");
    shown.dataset.value = value;
    box.append(shown);
  }

  return box;
}

function shownIn(box: HTMLElement) {
  return [...box.children].map((readout) => !readout.hasAttribute("hidden"));
}

function openPage(readouts: HTMLElement[] = []) {
  const listeners: { listener: Listener; options: unknown; type: string }[] = [];

  vi.stubGlobal("HTMLInputElement", TextField);
  vi.stubGlobal("HTMLTextAreaElement", TextArea);
  vi.stubGlobal("HTMLSelectElement", Select);

  vi.stubGlobal("document", {
    addEventListener: (type: string, listener: Listener, options: unknown) => {
      listeners.push({ listener, options, type });
    },
    querySelectorAll: () => readouts,
  });

  runInThisContext(KEEP_TYPING_SCRIPT);

  const dispatch = (kind: string, event: Parameters<Listener>[0]) => {
    listeners.filter((item) => item.type === kind).forEach(({ listener }) => listener(event));
  };

  const type = (target: unknown) => dispatch("input", { target });

  const paste = (target: unknown, text: string) =>
    dispatch("paste", { clipboardData: { getData: () => text }, target });

  return { listeners, paste, type };
}

describe("the keeper of words typed before a field's code arrives", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    globalThis.zoonkKeptTyping = undefined;
  });

  it("keeps the last words typed into each field that opted in, by its key", () => {
    const { type } = openPage();
    const goal = new TextField("learn", "goal", "textarea");
    const date = new TextField("2027-06-01", "date", "date");

    type(goal);
    goal.value = "learn to cook";
    type(goal);
    type(date);

    expect(globalThis.zoonkKeptTyping?.typed).toStrictEqual(
      new Map([
        ["goal", "learn to cook"],
        ["date", "2027-06-01"],
      ]),
    );
  });

  it("keeps the option picked in a select that opted in", () => {
    const { type } = openPage();
    const time = select("30", "time");

    time.value = "45";
    type(time);

    expect(globalThis.zoonkKeptTyping?.typed).toStrictEqual(new Map([["time", "45"]]));
  });

  it("ignores a field that didn't opt in and anything that isn't a text field", () => {
    const { type } = openPage();

    type(new TextField("search", null));
    type({ getAttribute: () => "goal", value: "not a field" });

    expect(globalThis.zoonkKeptTyping?.typed.size).toBe(0);
  });

  it("keeps a radio that opted in as picked, whatever its value", () => {
    const { type } = openPage();

    type(new TextField("weekly", "often", "radio"));

    expect(globalThis.zoonkKeptTyping?.typed).toStrictEqual(new Map([["often", KEPT_PICK]]));
  });

  it("shows the picked option in the readout keyed like its select, and only there", () => {
    const time = readoutBox("time", ["15", "30", "45"]);
    const other = readoutBox("other", ["15", "30"]);
    const { type } = openPage([time, other]);
    const picker = select("15", "time");

    picker.value = "30";
    type(picker);

    expect(shownIn(time)).toStrictEqual([false, true, false]);
    expect(shownIn(other)).toStrictEqual([true, true]);
  });

  it("stops keeping a field's words once its code took them", () => {
    const { type } = openPage();
    const goal = new TextField("learn", "goal");

    type(goal);
    globalThis.zoonkKeptTyping?.typed.delete("goal");
    globalThis.zoonkKeptTyping?.taken.add("goal");
    goal.value = "learn to cook";
    type(goal);

    expect(globalThis.zoonkKeptTyping?.typed.has("goal")).toBe(false);
  });

  it("keeps each text pasted into a box that opted in, apart from what was typed", () => {
    const { paste, type } = openPage();
    const goal = new TextField("Coral reefs", "goal", "textarea");

    type(goal);
    paste(goal, "Reefs grow slowly.");
    paste(goal, "They need light.");
    paste(new TextField("", null, "textarea"), "Not kept");
    paste(new TextField("", "name"), "Not a box");

    expect(globalThis.zoonkKeptTyping?.pasted).toStrictEqual(
      new Map([["goal", ["Reefs grow slowly.", "They need light."]]]),
    );
  });

  it("stops keeping a box's pastes once its code hears them itself", () => {
    const { paste } = openPage();
    const goal = new TextField("", "goal", "textarea");

    globalThis.zoonkKeptTyping?.taken.add("goal");
    paste(goal, "Reefs grow slowly.");

    expect(globalThis.zoonkKeptTyping?.pasted.size).toBe(0);
  });
});
