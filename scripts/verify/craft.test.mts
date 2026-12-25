import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { centerLeads, edgeLeads } from "./craft-edges.mts";
import { type Ink } from "./craft-probe.mts";
import { roomLeads } from "./craft.mts";

const LINE = 20;

function ink(label: string, left: number, top: number, overrides: Partial<Ink> = {}): Ink {
  return {
    bottom: top + LINE,
    context: -1,
    kind: "text",
    label,
    left,
    leftCounts: true,
    lines: 1,
    right: left + 80,
    rightCounts: false,
    top,
    ...overrides,
  };
}

/** A settings page on a phone: the column starts at 16 px and its rows end at 374 px. */
const column = [
  ink('"Settings"', 16, 100),
  ink('"Preferences"', 16, 160),
  ink('"Reminders"', 16, 200),
  ink('"Card"', 16, 240, { kind: "box", right: 374, rightCounts: true }),
];

/** The same page as the probe reports it: the title's "S" starts 1.6 px inside its box. */
const lettered = [ink('"Settings"', 16, 100, { inkLeft: 17.6 }), ...column.slice(1)];

const backArrow = ink('chevron-left icon in "Back"', 34.7, 30, {
  bare: true,
  kind: "icon",
  right: 41.3,
});

/** Craft rule ids are shared across reports. */
function checks(findings: { check: string }[]) {
  return findings.map((finding) => finding.check.split(" ")[0]);
}

describe("edges", () => {
  it("leads to the back arrow 18.7 px right of the edge the title and the rows share", () => {
    const [arrow, ...rest] = edgeLeads([...column, backArrow]);

    assert.deepEqual(rest, []);
    assert.equal(arrow?.check, "E2 a bare glyph sits on the edge by its ink");
    assert.equal(arrow?.value, 18.7);

    assert.match(
      arrow?.message ?? "",
      /"Back" starts 18\.7 px right of the left edge 4 things share/u,
    );
  });

  it("stays quiet when the arrow starts within 1 px of the title's first letter", () => {
    assert.deepEqual(edgeLeads([...lettered, { ...backArrow, left: 17.7, right: 24 }]), []);
  });

  it("leads to an arrow on the box's edge, 1.6 px left of the letter under it", () => {
    const [arrow] = edgeLeads([...lettered, { ...backArrow, left: 16, right: 22.7 }]);

    assert.equal(arrow?.check, "E2 a bare glyph sits on the edge by its ink");
    assert.equal(arrow?.value, 1.6);
    assert.match(arrow?.message ?? "", /starts 1\.6 px left of the letters of "Settings"/u);
  });

  it("leads to any part of a glyph outside its column's edge", () => {
    const [arrow] = edgeLeads([...column, { ...backArrow, left: 15.7, right: 22.4 }]);

    assert.equal(arrow?.value, 0.3);
    assert.match(arrow?.message ?? "", /starts 0\.3 px outside the left edge of "Settings"/u);
  });

  it("leaves a row's leading mark to its axis, and leads to a trailing chevron short of the edge", () => {
    const mark = ink("list-checks icon", 19.3, 300, { kind: "icon", right: 32.7 });

    const chevron = ink("chevron-right icon", 358, 160, {
      kind: "icon",
      right: 368.7,
      rightCounts: true,
    });

    const end = [130, 200].map((top) =>
      ink('"Off"', 330, top, { left: 330, right: 374, rightCounts: true }),
    );

    assert.deepEqual(checks(edgeLeads([...column, mark, chevron, ...end])), ["E3"]);
  });

  it("leaves a hanging indent alone: a line under a label that follows a mark", () => {
    const row = [
      ink("check icon", 16, 300, { kind: "icon", right: 32 }),
      ink('"Daily reminder"', 44, 300),
      ink('"At 8:00 on study days"', 44, 322),
    ];

    assert.deepEqual(edgeLeads([...column, ...row]), []);
  });

  it("leaves a mark on the axis other marks are centered on, as a sidebar's avatar", () => {
    const icons = [130, 160, 190].map((top) => ink("icon", 20, top, { kind: "icon", right: 36 }));
    const avatar = ink('"P"', 16, 260, { kind: "box", right: 40 });

    assert.deepEqual(edgeLeads([...column, ...icons, avatar]), []);
  });

  it("measures a panel's contents against each other, not against the page", () => {
    const panel = ink('"Next belt"', 16, 400, { inner: 0, kind: "box", right: 374 });

    const inside = [
      ink('"Next belt"', 32, 416, { context: 0 }),
      ink('"Yellow"', 32, 440, { context: 0 }),
    ];

    assert.deepEqual(edgeLeads([...column, panel, ...inside]), []);
  });

  it("leaves a highlighted row reaching past the column, since its contents start on the edge", () => {
    const highlight = ink('"Today"', 6, 400, { inner: 0, kind: "box", right: 384 });

    assert.deepEqual(
      edgeLeads([...column, highlight, ink('"Today"', 16, 410, { context: 0 })]),
      [],
    );
  });

  it("doesn't take a column of icons' blank sides for an edge", () => {
    const chevrons = [300, 340, 380].map((top) =>
      ink("chevron-down icon", 361.3, top, { kind: "icon", right: 370.7, rightCounts: true }),
    );

    assert.deepEqual(
      edgeLeads([ink('"Terms"', 335, 500, { right: 373, rightCounts: true }), ...chevrons]),
      [],
    );
  });
});

describe("an icon beside its text", () => {
  it("leads when their middles are more than 1 px apart", () => {
    const words = ink('"Content gap"', 36, 100);

    assert.deepEqual(
      checks(centerLeads([words, ink("lightbulb icon", 16, 103, { kind: "icon", right: 30 })])),
      ["E5"],
    );

    assert.deepEqual(
      centerLeads([words, ink("lightbulb icon", 16, 101, { kind: "icon", right: 30 })]),
      [],
    );
  });
});

function roomPanel(overrides: Partial<Ink>): Ink {
  return ink('"Ask Zu"', 16, 100, { bottom: 156, inner: 0, kind: "box", right: 374, ...overrides });
}

describe("a panel's room (S4)", () => {
  it("leads to a panel with less room above and below its content than beside it", () => {
    const [finding] = roomLeads([roomPanel({}), ink('"Explain this"', 32, 108, { context: 0 })]);
    assert.equal(finding?.value, 20);
  });

  it("stays quiet for even room, controls, a picture across a panel and a ragged end", () => {
    const held = ink('"Explain this"', 32, 116, { bottom: 140, context: 0 });
    assert.deepEqual(roomLeads([roomPanel({}), held]), []);

    assert.deepEqual(
      roomLeads([roomPanel({ control: true }), ink('"Go"', 32, 108, { context: 0 })]),
      [],
    );

    assert.deepEqual(
      roomLeads([roomPanel({}), ink("picture", 16, 100, { context: 0, kind: "picture" })]),
      [],
    );

    assert.deepEqual(
      roomLeads([roomPanel({ bottom: 130 }), ink('"x"', 32, 108, { context: 0 })]),
      [],
    );
  });
});
