// @vitest-environment jsdom
import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { read, setUpProbeDom } from "./alignment-probe-dom.mts";
import { evaluateCapture } from "./alignment.mts";

setUpProbeDom();

function rectList(rect: DOMRect): DOMRectList {
  return {
    0: rect,
    item: () => rect,
    length: 1,
    [Symbol.iterator]: () => [rect][Symbol.iterator](),
  };
}

function resize(selector: string, geometry: string) {
  const element = document.querySelector<HTMLElement>(selector);
  assert.ok(element);
  element.dataset.box = geometry;
}

const faults = (rule: string) => evaluateCapture(read()).filter((finding) => finding.rule === rule);

test("facts clip a hung separator, while clipped fact words still fail", () => {
  document.body.innerHTML = `<p data-slot="task-meta" data-box="16,0,120,40">
    <span style="display:block; overflow-x:clip" data-box="16,0,120,40">
      <span style="position:relative; display:inline-block" data-box="16,20,100,20">
        <span style="position:absolute; right:100%; white-space:pre" data-box="1.8,20,14.2,20">· </span>
        <span id="fact" data-box="16,20,100,20">364 days left</span>
      </span></span></p>`;

  assert.deepEqual(faults("cut"), []);
  resize("#fact", "16,20,140,20");
  assert.equal(faults("cut").length, 1);
});

test("a wrapped zero-height flex suffix is omitted, while an ordinary clipped label fails", () => {
  document.body.innerHTML = `<span style="display:flex; flex-wrap:wrap; overflow-x:hidden; overflow-y:hidden" data-box="16,0,150,16">
    <span data-box="16,0,150,16">November 14</span>
    <span id="suffix" style="height:0; white-space:pre" data-box="16,16,50,0"> · exam</span></span>`;

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const parent = this.commonAncestorContainer.parentElement;

    return rectList(
      parent?.id === "suffix" ? new DOMRect(16, 16, 50, 15) : new DOMRect(16, 0, 150, 16),
    );
  });

  assert.deepEqual(faults("cut"), []);
  resize("#suffix", "16,16,50,15");
  assert.equal(faults("cut").length, 1);
});

test("a link styled as a button can center its label, while a plain link still reads as text", () => {
  document.body.innerHTML =
    '<a href="/practice" class="group/button" data-box="16,0,288,40">Practice this topic</a>';

  assert.equal(read().elements.find((element) => element.part === "text")?.textRole, "button");

  document.querySelector("a")?.removeAttribute("class");
  assert.equal(read().elements.find((element) => element.part === "text")?.textRole, undefined);
});

test("the save word may wrap entirely out of sight beside its icon, never halfway", () => {
  document.body.innerHTML = `<p data-slot="verdict-save" style="display:flex; flex-wrap:wrap; overflow-x:hidden; overflow-y:hidden" data-box="16,0,24,20">
    <span id="word" aria-hidden="true" data-box="16,24,65,20">Saved</span></p>`;

  assert.deepEqual(faults("cut"), []);
  resize("#word", "16,10,65,20");
  assert.equal(faults("cut").length, 1);
});

test("a current topic fill belongs to its grid track, and still fails an unequal bleed", () => {
  document.body.innerHTML = `<main data-slot="page" data-box="280,0,1025,600">
    <div style="display:grid; grid-template-columns:320px 673px; column-gap:32px" data-box="280,0,1025,600">
      <button aria-current="true" style="grid-column-start:1; background-color:rgb(240,240,240)" data-box="270,0,340,44">Use powers of ten</button>
      <section style="grid-column-start:2" data-box="632,0,673,300">Questions</section>
    </div></main>`;

  assert.deepEqual(faults("column"), []);
  resize("button", "260,0,350,44");
  assert.equal(faults("column").length, 1);
});

test("a page frame filled unlike the body isn't a card, while a narrower card still is", () => {
  document.body.innerHTML = `<div style="background-color:rgb(20,20,24)" data-box="0,0,1024,600">
    <section id="wrap" data-box="40,0,944,300">
      <div role="tablist" style="background-color:rgb(40,40,44)" data-box="352,0,320,48">
        <button data-box="356,4,150,40">Exam prep</button>
        <button data-box="510,4,158,40">Language learning</button>
      </div></section></div>`;

  assert.deepEqual(faults("column"), []);
  document.querySelector("#wrap")?.setAttribute("style", "background-color:rgb(60,60,64)");
  assert.equal(faults("column").length, 1);
});

test("a picture that fills its frame past every edge is cropped, while one cut on a side still fails", () => {
  document.body.innerHTML = `<span style="display:block; position:relative; overflow:hidden" data-box="16,16,48,48">
    <img id="mark" alt="" style="position:absolute" data-box="10,10,60,60" /></span>`;

  assert.deepEqual(faults("cut"), []);
  resize("#mark", "24,16,60,48");
  assert.equal(faults("cut").length, 1);
});

test("code ids may wrap at hyphens, while a title leaving one word still fails", () => {
  document.body.innerHTML = `<h2 data-box="16,0,120,40">describe-a-function-output</h2>`;

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const lineStart = this.startOffset >= 20 ? 20 : 0;
    return rectList(new DOMRect(16 + 8 * (this.startOffset - lineStart), lineStart, 8, 20));
  });

  assert.deepEqual(faults("lone-word"), []);
  document.body.innerHTML = `<h2 data-box="16,0,200,40">Describe a function output</h2>`;
  assert.equal(faults("lone-word").length, 1);
});

test("a line past a clamp is never read, while the same line shown still leaves a lone word", () => {
  document.body.innerHTML =
    '<h2 style="overflow-y:hidden" data-box="16,0,200,40">Which one is the main way?</h2>';

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const line = [10, 22].filter((start) => this.startOffset >= start).length;
    const start = [0, 10, 22][line] ?? 0;
    return rectList(new DOMRect(16 + 8 * (this.startOffset - start), line * 20, 8, 20));
  });

  assert.deepEqual(faults("lone-word"), []);
  document.querySelector("h2")?.removeAttribute("style");
  assert.equal(faults("lone-word").length, 1);
});

test("a title's whitespace survives three single-word lines without a fixable orphan", () => {
  document.body.innerHTML = '<h2 data-box="16,0,120,60">Review self-study</h2>';

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const top = [7, 12].filter((start) => this.startOffset >= start).length * 20;
    return rectList(new DOMRect(16, top, 8, 20));
  });

  const capture = read();

  assert.deepEqual(capture.elements.find((element) => element.part === "text")?.lineTexts, [
    "Review",
    "self-",
    "study",
  ]);

  assert.equal(
    evaluateCapture(capture).filter((finding) => finding.rule === "lone-word").length,
    0,
  );
});

test("one token broken across lines never has a multiword line above its last", () => {
  document.body.innerHTML = '<h2 data-box="16,0,120,60">describe-function-output</h2>';

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const top = [8, 18].filter((start) => this.startOffset >= start).length * 20;
    return rectList(new DOMRect(16, top, 8, 20));
  });

  assert.equal(faults("lone-word").length, 0);
});

test("a card drawn at 90% has its padding drawn at 90% too, while a box past that still fails", () => {
  document.body.innerHTML = `<main data-slot="page" data-box="280,0,1025,600">
    <div id="card" style="background-color:rgb(255,255,255); padding-left:16px; padding-right:16px" data-box="400,100,252,180">
      <span style="display:block; background-color:rgb(250,220,230)" data-box="414.4,120,223.2,36"></span></div></main>`;

  const card = document.querySelector<HTMLElement>("#card");
  assert.ok(card);
  Object.defineProperties(card, { offsetHeight: { value: 200 }, offsetWidth: { value: 280 } });

  assert.deepEqual(faults("column"), []);
  resize("span", "410,120,232,36");
  assert.equal(faults("column").length, 1);
});

test("a hovered row's fill is a highlight, and still fails an unequal bleed", () => {
  document.body.innerHTML = `<main data-slot="page" data-box="260,0,840,600">
    <a href="/phase" id="row" style="display:block; background-color:rgb(240,240,240)" data-box="250,0,860,44">Expressions and first equations</a>
  </main>`;

  const hover = vi.spyOn(Element.prototype, "matches").mockImplementation(function hovered(
    this: Element,
    selector: string,
  ) {
    return selector === ":hover" ? this.id === "row" : this.closest(selector) === this;
  });

  assert.deepEqual(faults("column"), []);
  resize("#row", "245,0,865,44");
  assert.equal(faults("column").length, 1);
  resize("#row", "250,0,860,44");
  hover.mockRestore();
  assert.equal(faults("column").length, 1);
});

test("a hovered kit button past the column is still a box off the column", () => {
  document.body.innerHTML = `<main data-slot="page" data-box="260,0,840,600">
    <button id="save" style="--button-variant:default; background-color:rgb(20,20,20)" data-box="250,0,860,44">Save</button>
  </main>`;

  const hover = vi.spyOn(Element.prototype, "matches").mockImplementation(function hovered(
    this: Element,
    selector: string,
  ) {
    return selector === ":hover" ? this.id === "save" : this.closest(selector) === this;
  });

  assert.equal(faults("column").length, 1);
  hover.mockRestore();
});

test("a scene's picture over words fails, while one beside them or cut off by its card passes", () => {
  document.body.innerHTML = `<div style="overflow-x:clip; overflow-y:clip" data-box="0,0,350,620">
    <p data-box="16,100,200,20">The real exam’s sections</p>
    <div data-slot="scene" data-box="0,0,350,620">
      <div id="piece" data-box="30,90,290,500"><img alt="" data-box="30,90,290,500"></div></div></div>`;

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(() =>
    rectList(new DOMRect(16, 100, 200, 20)),
  );

  assert.deepEqual(
    faults("cut").map((fault) => fault.message),
    ["a scene's picture covers words"],
  );

  resize("#piece", "30,130,290,500");
  assert.deepEqual(faults("cut"), []);
});

test("a scene's drawing runs off its poster, while the words it cuts itself still fail", () => {
  document.body.innerHTML = `<div style="overflow-x:clip; overflow-y:clip" data-box="0,0,350,620">
    <div data-slot="scene" data-box="0,0,350,620">
      <div id="sheet" aria-hidden="true" data-box="200,100,200,200"><p data-box="210,110,180,20">Lesson 1</p></div></div></div>`;

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(() =>
    rectList(new DOMRect(210, 110, 180, 20)),
  );

  assert.deepEqual(faults("cut"), []);
  document.querySelector<HTMLElement>("#sheet")?.style.setProperty("overflow-x", "hidden");
  resize("#sheet", "200,100,100,200");
  assert.equal(faults("cut").length, 1);
});

/** Letters 12 wide that start at 40, each a little lower than the one before, as 4 degrees draw them. */
function drawTiltedLetters(lettersInLine: number) {
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const line = Math.floor(this.startOffset / lettersInLine);
    const x = 40 + (this.startOffset % lettersInLine) * 12;
    return rectList(new DOMRect(x, 100 + line * 24 + (x - 40) * 0.07, 12, 20));
  });
}

const readLineTexts = () => read().elements.find((element) => element.part === "text")?.lineTexts;

test("one line on a scene's tilted piece reads as one, while text that wraps there reads as its lines", () => {
  document.body.innerHTML = `<div data-slot="scene" data-box="0,0,350,620">
    <div style="transform:matrix(0.9976, 0.0698, -0.0698, 0.9976, 0, 0)" data-box="20,90,300,100">
      <p style="text-align:center" data-box="40,100,240,40">How small is an atom?</p></div></div>`;

  drawTiltedLetters(40);
  assert.deepEqual(readLineTexts(), ["How small is an atom?"]);
  drawTiltedLetters(10);
  assert.equal(readLineTexts()?.length, 3);
});

function memberRow(action: string) {
  return `<div data-list="flat" data-slot="list-group" data-box="16,0,358,44"><div data-slot="list-row" data-box="16,0,358,44">
    <span data-slot="list-row-leading" data-box="16,12,20,20"><button data-size="icon-sm" style="background:transparent; border:0" data-box="16,12,20,20"><svg data-box="18,14,16,16"></svg></button></span>
    <span data-slot="list-row-title" data-box="48,12,100,20">Tomas Reed</span>
    <span data-slot="list-row-trailing" data-box="290,12,51,20">Member</span>${action}</div></div>`;
}

test("a menu button after a value is the row's end, while one that stops short still fails", () => {
  document.body.innerHTML = memberRow(
    `<button data-slot="dropdown-menu-trigger" data-size="icon-sm" style="background:transparent; border:0" data-box="350,6,32,32">
      <span data-slot="busy-content" data-box="358,14,16,16"><svg id="dots" data-box="358,14,16,16"></svg></span>
      <span data-slot="busy-spinner" data-box="350,6,32,32"><svg data-box="358,14,16,16"></svg></span></button>`,
  );

  assert.equal(read().elements.filter((element) => element.part === "end").length, 1);
  assert.deepEqual(faults("end-edge"), []);

  resize("#dots", "348,14,16,16");
  assert.equal(faults("end-edge")[0]?.measured, 10);
});

test("a button that starts a row isn't its end, so a value that ends short still fails", () => {
  document.body.innerHTML = memberRow("");

  assert.equal(read().elements.filter((element) => element.part === "end").length, 0);
  assert.equal(faults("end-edge")[0]?.measured, 33);
});
