// @vitest-environment jsdom
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { focusReturned } from "./keys-probe.mts";
import { type Target } from "./measure.mts";
import { installPageHelpers } from "./page-helpers.mts";
import { compareLayout, markActions, snapshotLayout } from "./states-probe.mts";
import { walkStates } from "./states.mts";

vi.mock("./network-quiet.mts", () => ({
  waitForNetworkIdle: () => Promise.resolve(true),
  watchNetwork: () => ({ quietFor: () => true }),
}));

vi.mock("./states-wait.mts", () => ({
  holdStill: () => Promise.resolve(),
  settle: () => Promise.resolve(),
}));

const CONTROL_HEIGHT = 44;
const GROWN_WIDTH = 200;

beforeEach(() => {
  installPageHelpers();
  const box = new DOMRect(0, 0, 100, CONTROL_HEIGHT);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(box);

  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue(
    Object.assign([box], { item: () => box }),
  );

  Object.defineProperty(Element.prototype, "checkVisibility", {
    configurable: true,
    value: () => true,
  });

  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => [],
  });

  Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: () => [] });

  Object.defineProperty(HTMLElement.prototype, "innerText", {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent;
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function elements(selector: string) {
  return [...document.querySelectorAll<HTMLElement>(selector.replaceAll(":visible", ""))];
}

function fixture(html: string) {
  const origin = "https://fixture.test/";

  const state = {
    clicks: [] as string[],
    closed: false,
    fills: [] as string[],
    url: "about:blank",
  };

  const requests: { method: string; aborted: boolean; continued: boolean }[] = [];

  function locator(selector: string) {
    const element = () => elements(selector)[0];

    return {
      boundingBox: async () => null,
      click: async () => {
        const node = element();
        assert.ok(node);
        state.clicks.push(node.id);
        node.click();
      },
      count: async () => elements(selector).length,
      evaluate: async (run: (node: HTMLElement) => unknown) => {
        const node = element();
        assert.ok(node);
        return run(node);
      },
      fill: async (value: string) => {
        const node = element();
        assert.ok(node instanceof HTMLInputElement);
        node.value = value;
        state.fills.push(`${node.id}=${value}`);
        node.dispatchEvent(new Event("input", { bubbles: true }));
      },
      first: () => locator(selector),
      focus: async () => element()?.focus(),
      hover: () => Promise.resolve(),
      inputValue: async () => {
        const node = element();
        return node instanceof HTMLInputElement ? node.value : "";
      },
      isVisible: async () => element() !== undefined,
    };
  }

  const context = {
    route: async (_pattern: string, handle: (route: unknown) => Promise<void>) => {
      await Promise.all(
        ["GET", "HEAD", "OPTIONS", "POST", "PUT", "DELETE"].map(async (method) => {
          const request = { aborted: false, continued: false, method };
          requests.push(request);

          await handle({
            abort: async () => {
              request.aborted = true;
            },
            continue: async () => {
              request.continued = true;
            },
            request: () => ({ method: () => method }),
          });
        }),
      );
    },
    setStorageState: () => Promise.resolve(),
  };

  const page = {
    addInitScript: () => Promise.resolve(),
    context: () => context,
    evaluate: async (run: (argument: unknown) => unknown, argument?: unknown) => run(argument),
    frames: () => [],
    goto: async (url: string) => {
      state.url = url;
      document.body.innerHTML = html;
    },
    keyboard: { press: () => Promise.resolve() },
    locator,
    mouse: {
      down: () => Promise.resolve(),
      move: () => Promise.resolve(),
      up: () => Promise.resolve(),
    },
    on: vi.fn(),
    screenshot: (_options: { path: string }) => Promise.resolve(),
    url: () => state.url,
    waitForLoadState: () => Promise.resolve(),
    waitForTimeout: () => Promise.resolve(),
  };

  const boundary: unknown = {
    baseUrl: origin,
    browser: {
      newContext: async () => ({
        addInitScript: async (run: () => unknown) => run(),
        close: async () => {
          state.closed = true;
        },
        newPage: async () => page,
      }),
    },
    out: ".",
    shortcuts: null,
  };

  const target = boundary as Target;

  return { page, requests, state, target };
}

test("re-marks actions after navigation and reports how much it tried and skipped", async () => {
  const { state, target } = fixture(
    '<input id="first" /><input id="second" /><button id="gone">Gone</button>',
  );

  document.addEventListener(
    "input",
    () => {
      if (state.url.endsWith("/")) {
        state.url += "changed";
      }
    },
    { once: true },
  );

  const report = await walkStates(target, { path: "/", viewport: "phone" });
  assert.ok(state.fills.includes("second=a"));
  assert.equal(report.actionsTried, 3);
  assert.equal(report.actionsSkipped, 0);
  assert.equal(report.panelsOpened, 0);
  assert.equal(state.closed, true);
});

test("aborts every write while allowing reads", async () => {
  const { requests, target } = fixture("");
  await walkStates(target, { path: "/", viewport: "phone" });

  assert.deepEqual(
    requests.filter((request) => request.continued).map((request) => request.method),
    ["GET", "HEAD", "OPTIONS"],
  );

  assert.deepEqual(
    requests.filter((request) => request.aborted).map((request) => request.method),
    ["POST", "PUT", "DELETE"],
  );
});

test("counts actions whose controls disappeared as skipped", async () => {
  const { target } = fixture('<input id="first" /><button id="gone">Gone</button>');

  document.addEventListener("input", () => document.querySelector("#gone")?.remove(), {
    once: true,
  });

  const report = await walkStates(target, { path: "/", viewport: "phone" });
  assert.equal(report.actionsTried, 1);
  assert.equal(report.actionsSkipped, 1);
});

test("walks the first links of a long list, and every other control", async () => {
  const rows = Array.from({ length: 30 }, (_, row) => `<li><a href="/${row}">Row ${row}</a></li>`);
  const { target } = fixture(`<ol>${rows.join("")}</ol><button>Adjust plan</button>`);

  const report = await walkStates(target, { path: "/", viewport: "phone" });
  assert.equal(report.actionsTried, 13);
  assert.equal(report.actionsSkipped, 18);
});

test("undoes a tab switch in its own list without pressing an active tab twice", async () => {
  const { state, target } = fixture(`
    <div role="tablist">
      <button role="tab" id="language" aria-selected="false"></button>
      <button role="tab" id="exam" aria-selected="true"></button>
    </div>
    <div role="tablist">
      <button role="tab" id="week" aria-selected="true"></button>
      <button role="tab" id="month" aria-selected="false"></button>
    </div>`);

  const report = await walkStates(target, {
    capture: async (_, step) => {
      if (step !== "page") {
        return;
      }

      for (const tab of elements("[role=tab]")) {
        tab.addEventListener("click", () => {
          tab.parentElement
            ?.querySelector("[aria-selected=true]")
            ?.setAttribute("aria-selected", "false");

          tab.setAttribute("aria-selected", "true");
        });
      }
    },
    path: "/",
    press: { browser: target.browser, seen: new Set() },
    viewport: "phone",
  });

  assert.deepEqual(report.findings, []);

  expect(state.clicks).toStrictEqual(["language", "exam", "exam", "week", "month", "week"]);
});

test("never clicks a link or submit tab when restoring tabs or radio choices", async () => {
  const { state, target } = fixture(`
    <input id="radio" type="radio">
    <div role="tablist">
      <a role="tab" href="/other" aria-selected="true"></a>
      <button role="tab" id="preview"></button>
    </div>
    <form role="tablist">
      <button role="tab" aria-selected="true"></button>
      <button role="tab" id="sample" type="button"></button>
    </form>`);

  const report = await walkStates(target, {
    path: "/",
    press: { browser: target.browser, seen: new Set() },
    viewport: "phone",
  });

  assert.deepEqual(report.findings, []);
  assert.deepEqual(state.clicks, ["radio", "preview", "sample"]);
});

function openDetailsOnClick() {
  document.addEventListener(
    "click",
    () => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div role="dialog" aria-label="Details" data-slot="dialog-content" tabindex="-1"><button data-slot="dialog-close" aria-label="Close"></button></div>',
      );

      document.querySelector<HTMLElement>("[role=dialog]")?.focus();
    },
    { once: true },
  );
}

test("counts a marked panel opener and measures its Escape close", async () => {
  const { page, target } = fixture('<button aria-haspopup="dialog" id="open">Details</button>');

  openDetailsOnClick();

  page.keyboard.press = async () => {
    document.querySelector("[role=dialog]")?.remove();
    document.querySelector<HTMLElement>("#open")?.focus();
  };

  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const report = await walkStates(target, { path: "/", viewport: "phone" });
  assert.equal(report.panelsOpened, 1);
  assert.equal(report.actionsTried, 1);
  assert.ok(!report.findings.some((finding) => finding.message.includes("focus")));
});

test("turns an observed field resize into a lead instead of silently returning no findings", async () => {
  const { target } = fixture('<input id="grows" />');

  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function width(
    this: HTMLInputElement,
  ) {
    return this.value ? GROWN_WIDTH : 100;
  });

  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(CONTROL_HEIGHT);
  const report = await walkStates(target, { path: "/", viewport: "phone" });

  assert.ok(
    report.findings.some(
      (finding) => finding.check.startsWith("X3") && finding.message.includes("typing"),
    ),
  );
});

function menuClick(event: Event) {
  const node = event.target;

  if (!(node instanceof Element)) {
    return;
  }

  if (node.id === "menu-trigger") {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div role="menu" id="options" tabindex="-1"><button id="edit" role="menuitem" aria-haspopup="dialog">Edit</button></div>',
    );

    document.querySelector<HTMLElement>("[role=menu]")?.focus();
  }

  if (node.id === "edit") {
    document.querySelector("[role=menu]")?.remove();

    document.body.insertAdjacentHTML(
      "beforeend",
      '<div role="dialog" data-slot="dialog-content" tabindex="-1"><h2>Edit</h2><button data-slot="dialog-close">Close</button></div>',
    );

    document.querySelector<HTMLElement>("[role=dialog]")?.focus();
  }
}

test("takes a task menu left open by its switch to the task, never to the task's header", () => {
  document.body.innerHTML =
    '<div data-task-header><button aria-haspopup="menu" data-zoonk-act="menu">Options</button></div><button id="tile">Tile</button>';

  const target = { opener: "switch", returnTo: "menu" };
  document.querySelector<HTMLElement>("#tile")?.focus();
  assert.equal(focusReturned(target), true);
  assert.equal(focusReturned({ opener: "menu" }), true);
  document.querySelector<HTMLElement>("[data-zoonk-act=menu]")?.focus();
  assert.equal(focusReturned({ opener: "menu" }), false);
});

test("returns from a closed drawer’s confirmation to its surviving trigger", () => {
  document.body.innerHTML =
    '<button id="sheet" aria-haspopup="dialog" aria-controls="answers">Sheet</button><div role="dialog" data-slot="drawer-popup" id="answers"><button aria-haspopup="dialog">Hand in</button></div><button id="other">Other</button>';

  const actions = markActions("body");
  const handIn = actions.find(({ name }) => name === "Hand in");
  assert.ok(handIn);
  document.querySelector("#answers")?.remove();
  document.querySelector<HTMLElement>("#sheet")?.focus();
  const target = { opener: handIn.id, returnTo: handIn.returnTo };
  assert.equal(focusReturned(target), true);
  document.querySelector<HTMLElement>("#other")?.focus();
  assert.equal(focusReturned(target), false);
});

test("opens a menu item's panel and accepts focus on the surviving menu trigger", async () => {
  const { page, target } = fixture(
    '<button id="menu-trigger" aria-haspopup="menu" aria-controls="options">Options</button><button id="unrelated">Other</button>',
  );

  document.addEventListener("click", menuClick);

  page.keyboard.press = async () => {
    document.querySelector("[role=dialog]")?.remove();
    document.querySelector<HTMLElement>("#menu-trigger")?.focus();
  };

  vi.stubGlobal("matchMedia", () => ({ matches: false }));

  try {
    const report = await walkStates(target, { path: "/", viewport: "phone" });
    assert.equal(report.panelsOpened, 2);
    assert.ok(!report.findings.some(({ message }) => message.includes("focus")));
    assert.equal(document.querySelector("[role=menu]"), null);
    const trigger = document.querySelector<HTMLElement>("#menu-trigger")?.dataset.zoonkAct;
    assert.ok(trigger);
    document.querySelector<HTMLElement>("#unrelated")?.focus();
    assert.equal(focusReturned({ opener: "edit", returnTo: trigger }), false);
  } finally {
    document.removeEventListener("click", menuClick);
  }
});

test.each([
  { closes: true, fails: false, focus: "open" },
  { closes: true, fails: true, focus: "other" },
  { closes: false, fails: true, focus: "open" },
])(
  "checks Escape before a layout fault reloads the page (closed $closes, focus $focus)",
  async ({ closes, focus, fails }) => {
    const { page, target } = fixture(
      '<button aria-haspopup="dialog" aria-label="Details" id="open"></button><div tabindex="-1" id="other"></div>',
    );

    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(CONTROL_HEIGHT);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));

    openDetailsOnClick();

    page.keyboard.press = async () => {
      if (closes) {
        document.querySelector("[role=dialog]")?.remove();
      }

      Object.defineProperty(document.querySelector("#other"), "offsetLeft", { value: 10 });
      document.querySelector<HTMLElement>(`#${focus}`)?.focus();
    };

    const report = await walkStates(
      { ...target, out: tmpdir() },
      { path: "/", press: { browser: target.browser, seen: new Set() }, viewport: "laptop" },
    );

    assert.ok(report.findings.some(({ check }) => check === "Press: not back after undoing it"));

    assert.equal(
      report.findings.some(({ message }) => message.includes("didn't close on Esc")),
      fails,
    );
  },
);

test("a press catches a moving hairline but ignores a fully clipped announcement", () => {
  document.body.innerHTML = '<span style="clip-path: inset(50%)">On the keys</span><hr>';
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(1);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(1);
  const left = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockReturnValue(0);
  snapshotLayout();
  left.mockReturnValue(16);

  assert.deepEqual(
    compareLayout("key").moved.map(({ label }) => label),
    ["hr"],
  );
});

test("the press walk reaches the demo's controls past its introduction", async () => {
  const { page, state, target } = fixture('<div data-still-enter="1"></div>');

  page.keyboard.press = async () => {
    document.body.innerHTML = '<button id="note" aria-label="C" aria-pressed="false"></button>';
  };

  await walkStates(target, {
    path: "/demo/lesson-piano",
    press: { browser: target.browser, seen: new Set() },
    viewport: "phone",
  });

  assert.ok(state.clicks.includes("note"));
});

test("clicks a plain button and every row of a menu, and pictures each thing they open", async () => {
  const { page, state, target } = fixture(
    '<button id="add">Add a chapter</button><button id="more" aria-haspopup="menu">More</button>',
  );

  const pictures: string[] = [];
  const out = await mkdtemp(join(tmpdir(), "openings-"));

  const menu =
    '<div role="menu"><div role="menuitem" id="rename">Rename</div><div role="menuitem" id="remove">Remove</div></div>';

  function openOnClick({ target: node }: Event) {
    if (!(node instanceof Element) || !node.id) {
      return;
    }

    document.querySelector("[role=menu]")?.remove();

    document.body.insertAdjacentHTML(
      "beforeend",
      node.id === "more"
        ? menu
        : `<div role="dialog" data-slot="dialog-content">${node.textContent} form</div>`,
    );
  }

  document.addEventListener("click", openOnClick);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));

  page.screenshot = async ({ path }) => {
    if (path.includes("-opened")) {
      pictures.push(document.querySelector("[role=dialog], [role=menu]")?.textContent ?? "");
    }
  };

  page.keyboard.press = async () => {
    document.querySelector("[role=dialog], [role=menu]")?.remove();
  };

  try {
    const report = await walkStates(
      { ...target, out },
      { path: "/", press: { browser: target.browser, seen: new Set() }, viewport: "phone" },
    );

    assert.deepEqual(pictures, [
      "RenameRemove",
      "Rename form",
      "Remove form",
      "Add a chapter form",
    ]);

    assert.deepEqual(state.clicks, ["more", "more", "rename", "more", "remove", "add"]);
    assert.equal(report.opened?.length, pictures.length);
  } finally {
    document.removeEventListener("click", openOnClick);
    await rm(out, { force: true, recursive: true });
  }
});
