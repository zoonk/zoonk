import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type CaptureElement } from "./alignment-capture.mts";
import { element, fixtureCapture } from "./alignment-fixtures.mts";
import { evaluateCapture } from "./alignment.mts";

/**
 * Page rule fixtures describe what a capture records and how many findings it produces.
 */
function findings(rule: string, elements: CaptureElement[]) {
  return evaluateCapture(fixtureCapture(elements))
    .filter((finding) => finding.rule === rule)
    .map((finding) => finding.detail);
}

function text(lineTexts: string[], textRole?: CaptureElement["textRole"]) {
  return element({
    group: null,
    id: "text",
    lineTexts,
    name: `"${lineTexts.join(" ")}"`,
    part: "text",
    piece: "page",
    ...(textRole ? { textRole } : {}),
  });
}

describe("a line never ends with a separator: lines ending in a dot, a dash or a slash = 0", () => {
  it("fails a facts line that wraps after its middle dot", () => {
    assert.deepEqual(findings("line-end", [text(["2 min · Nível A2 ·", "4 objetivos"], "facts")]), [
      '"2 min · Nível A2 · 4 objetivos": line 1 ends with "·"',
    ]);
  });

  it("fails a spaced dash or slash at a line's end, in a wrapped label", () => {
    assert.equal(findings("line-end", [text(["Monday —", "Friday"], "label")]).length, 1);
    assert.equal(findings("line-end", [text(["3 /", "5 done"], "facts")]).length, 1);
  });

  it("passes a hyphenated word or a path broken where it may break, and a dot that starts a line", () => {
    assert.deepEqual(findings("line-end", [text(["a well-", "known rule"])]), []);
    assert.deepEqual(findings("line-end", [text(["zoonk.com/plan/", "abc"])]), []);
    assert.deepEqual(findings("line-end", [text(["2 min", "· Nível A2"], "facts")]), []);
  });
});

describe("a wrapped title, facts line or button label never leaves one word alone", () => {
  it('fails a last line of one word at any length ("dias")', () => {
    assert.deepEqual(findings("lone-word", [text(["Faltam 3", "dias"], "title")]), [
      '"Faltam 3 dias": "dias" alone on its last line',
    ]);
  });

  it("passes two words, one line, and running text that isn't a title", () => {
    assert.deepEqual(findings("lone-word", [text(["Your plan for", "the week"], "title")]), []);
    assert.equal(findings("lone-word", [text(["Uma semana", "concluídas"], "facts")]).length, 1);
    assert.deepEqual(findings("lone-word", [text(["Build my plan"], "button")]), []);
    assert.deepEqual(findings("lone-word", [text(["A sentence that wraps", "here"])]), []);
  });

  it("passes one word on every line when large text leaves no better break", () => {
    assert.deepEqual(findings("lone-word", [text(["Explore", "courses"], "title")]), []);

    assert.deepEqual(
      findings("lone-word", [text(["Advanced", "quantum", "physics"], "button")]),
      [],
    );
  });

  it("passes a lone last word too wide to share a line with the word before it", () => {
    const wide = { ...text(["“Kompozisyon yazıyorum ama kimse", "değerlendirmiyor.”"], "title") };

    assert.deepEqual(findings("lone-word", [{ ...wide, loneWordRoom: false }]), []);
    assert.equal(findings("lone-word", [{ ...wide, loneWordRoom: true }]).length, 1);
  });

  it("passes a balanced wrap whose one-word last line is at least half the widest line", () => {
    const balanced = text(["“My files are", "everywhere.”"], "title");

    assert.deepEqual(findings("lone-word", [{ ...balanced, lastLineShare: 0.8 }]), []);
    assert.deepEqual(findings("lone-word", [{ ...balanced, lastLineShare: 0.5 }]), []);
  });

  it("fails a one-word last line shorter than half the widest line", () => {
    const short = text(["Advanced quantum physics for", "beginners"], "title");

    assert.equal(findings("lone-word", [{ ...short, lastLineShare: 0.49 }]).length, 1);
  });

  it("still fails a lone last word after a multiword line", () => {
    assert.equal(
      findings("lone-word", [text(["Advanced quantum", "physics"], "button")]).length,
      1,
    );
  });

  it("counts a number as a word and a separator alone as none", () => {
    assert.equal(findings("lone-word", [text(["Level A2 ·", "+200"], "facts")]).length, 1);
    assert.deepEqual(findings("lone-word", [text(["Level A2 · 4", "·"], "facts")]), []);
  });
});

function centered(lineTexts: string[], fields: Partial<CaptureElement> = {}): CaptureElement {
  return { ...text(lineTexts), align: "center", bounds: [20, 120, 350, 96], ...fields };
}

function centeredAt(width: number, elements: CaptureElement[]) {
  const capture = fixtureCapture(elements);

  return evaluateCapture({ ...capture, configuration: { ...capture.configuration, width } })
    .filter((finding) => finding.rule === "centered-lines")
    .map((finding) => finding.detail);
}

describe("a text that wraps in one column is left-aligned: centered texts of two lines or more = 0", () => {
  it("fails a public page's hero headline and its lead centered across the phone's column", () => {
    const capture = fixtureCapture([
      centered(["Your exam has a date.", "Now it has a plan."], { textRole: "title" }),
      centered(["We read your exam's official", "documents and plan every subject."]),
    ]);

    assert.deepEqual(
      evaluateCapture({ ...capture, publicPage: true })
        .filter((finding) => finding.rule === "centered-lines")
        .map((finding) => finding.detail),
      [
        '"Your exam has a date. Now it has a plan.": 2 centered lines',
        '"We read your exam\'s official documents and plan every subject.": 2 centered lines',
      ],
    );
  });

  it("passes an app screen's title that takes a second line on a narrow phone, and fails the sentence under it", () => {
    assert.deepEqual(
      centeredAt(320, [
        centered(["Anmelden oder", "Konto erstellen"], {
          bounds: [16, 168, 288, 68],
          textRole: "title",
        }),
        centered(["Meld dich zuerst mit deinem", "Zoonk-Konto an."], {
          bounds: [16, 297, 288, 48],
        }),
      ]),
      ['"Meld dich zuerst mit deinem Zoonk-Konto an.": 2 centered lines'],
    );
  });

  it("passes the same text left-aligned, and a centered single line", () => {
    assert.deepEqual(
      findings("centered-lines", [
        centered(["Your exam has a date.", "Now it has a plan."], { align: "start" }),
        centered(["No mistakes to review"], { textRole: "title" }),
      ]),
      [],
    );
  });

  it("passes a button's label, a dialog's text and tiles that share their row", () => {
    assert.deepEqual(
      findings("centered-lines", [
        centered(["Start the free", "lesson"], { textRole: "button" }),
        centered(["Your answers are saved.", "You can finish later."], { surface: "Leave?" }),
        centered(["Lessons", "this week"], { bounds: [20, 300, 167, 40] }),
        centered(["Minutes", "studied"], { bounds: [203, 300, 167, 40] }),
      ]),
      [],
    );
  });

  it("passes a story stage's title that wraps under its centered object", () => {
    assert.deepEqual(
      findings("centered-lines", [
        centered(["What if? When ownership", "is diluted"], { stage: true, textRole: "title" }),
      ]),
      [],
    );
  });

  it("passes a title in a narrow centered form on a tablet", () => {
    assert.deepEqual(
      centeredAt(820, [
        centered(["Log in or create", "an account"], { bounds: [235, 160, 350, 64] }),
      ]),
      [],
    );
  });

  it("fails a tablet's one-column hero and passes a laptop's centered hero", () => {
    const hero = ["Every goal starts with", "one sentence."];

    assert.equal(centeredAt(820, [centered(hero, { bounds: [40, 160, 740, 192] })]).length, 1);

    assert.deepEqual(centeredAt(1440, [centered(hero, { bounds: [120, 160, 1200, 192] })]), []);
  });

  it("fails as not measured when a text's alignment wasn't recorded", () => {
    const { align: _align, ...unaligned } = centered(["One", "two"]);

    assert.ok(
      evaluateCapture(fixtureCapture([unaligned])).some(
        (finding) => finding.rule === "centered-lines" && finding.level === "not-measured",
      ),
    );
  });
});

function control(
  id: string,
  [x, y, width, height]: [number, number, number, number],
  surface = "page",
) {
  return element({
    bounds: [x, y, width, height],
    group: null,
    id,
    name: `"${id}"`,
    part: "control",
    piece: "page",
    surface,
  });
}

describe("controls in one row share a height: distinct heights per row = 1", () => {
  it("fails a 36 px Save beside a 44 px date field", () => {
    assert.deepEqual(
      findings("one-height", [
        control("date", [16, 100, 260, 44]),
        control("Save", [284, 104, 90, 36]),
      ]),
      ['"date" 44, "Save" 36'],
    );
  });

  it("passes one height, controls in different rows or far apart, and a dialog's over the page's", () => {
    assert.deepEqual(
      findings("one-height", [
        control("Skip", [16, 784, 95, 44]),
        control("Continue", [119, 784, 255, 44]),
      ]),
      [],
    );

    assert.deepEqual(
      findings("one-height", [
        control("Add", [16, 100, 90, 36]),
        control("Save", [16, 150, 90, 44]),
      ]),
      [],
    );

    assert.deepEqual(
      findings("one-height", [
        control("Back", [16, 20, 44, 44]),
        control("Share", [300, 24, 74, 36]),
      ]),
      [],
    );

    assert.deepEqual(
      findings("one-height", [
        control("Field", [16, 100, 260, 44]),
        control("Close", [284, 104, 36, 36], "Rename #1"),
      ]),
      [],
    );
  });
});

function cut(name: string, overflow: [number, number]) {
  return element({
    bounds: [16, 300, 358, 120],
    group: null,
    id: `cut.${name}`,
    name: '"Card"',
    overflow,
    part: "cut",
    piece: "page",
    text: name,
  });
}

describe("nothing is cut that isn't in a scroller: a text or control past its visible box = 0", () => {
  it("fails a keyboard wider than its card, by how far it passes", () => {
    assert.deepEqual(findings("cut", [cut('"C D E F G A B"', [96, 0])]), [
      '"C D E F G A B" is cut by "Card": 96 past it across',
    ]);
  });
});

/** A list row whose title's capitals are `title` tall and its helper's `helper`. */
function helped(title: number, helper: number) {
  return [
    element({ bounds: [16, 0, 358, 300], group: null, id: "g", part: "group" }),
    element({ bounds: [16, 0, 358, 56], id: "r0", part: "row" }),
    element({
      capBottom: 20 + title,
      capTop: 20,
      id: "t0",
      ink: [16, 14, 120, 20],
      part: "label",
      row: "r0",
      text: "Rename",
    }),
    element({
      capBottom: 40 + helper,
      capTop: 40,
      id: "n0",
      ink: [16, 36, 160, 16],
      part: "note",
      row: "r0",
      text: "Change what you call it",
    }),
  ];
}

describe("a helper's text is smaller than its title in the same group", () => {
  it("uses measured font sizes when an inline symbol prevents reading the helper's capitals", () => {
    const elements = helped(9.9, 0).map((part) => ({
      ...part,
      ...(part.part === "label" ? { fontSize: 14, type: "rowTitle" } : {}),
      ...(part.part === "note"
        ? { capTop: "not measured" as const, fontSize: 12, type: "meta" }
        : {}),
    }));

    assert.deepEqual(findings("helper", elements), []);

    assert.equal(
      findings(
        "helper",
        elements.map((part) => (part.part === "note" ? { ...part, fontSize: 14 } : part)),
      )[0],
      '"Rename": its helper "Change what you call it" is 14 tall, its title 14',
    );
  });

  it("compares multiword font families even when the script has no measured capitals", () => {
    const elements = helped(0, 0).map((part) => ({
      ...part,
      capBottom: "not measured" as const,
      capTop: "not measured" as const,
      type: part.part === "label" ? "Geist Mono 14px 500 20px" : "Geist Mono 12px 400 16px",
    }));

    assert.deepEqual(findings("helper", elements), []);
  });

  it("passes a 12 px helper under a 14 px title, by their capitals", () => {
    assert.deepEqual(findings("helper", helped(9.9, 8.5)), []);
  });

  it("fails a helper as large as its title or larger", () => {
    assert.deepEqual(findings("helper", helped(9.9, 9.9)), [
      '"Rename": its helper "Change what you call it" is 9.9 tall, its title 9.9',
    ]);

    assert.equal(findings("helper", helped(8.5, 9.9)).length, 1);
  });
});
