// @vitest-environment jsdom
import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { read, setUpProbeDom } from "./alignment-probe-dom.mts";
import { evaluateCapture } from "./alignment.mts";

setUpProbeDom();

test("records outlined controls as well as filled actions for the row-height rule", () => {
  document.body.innerHTML = `<input data-box="16,100,260,44"><button data-box="284,104,90,36">Save</button>`;
  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "one-height").length, 1);
});

test("records content clipped by a card but allows a declared clamp and a nested scroller", () => {
  document.body.innerHTML = `<div style="overflow-x: hidden" data-box="16,0,120,40">
    <span data-box="16,0,180,20">A wide keyboard</span></div>`;

  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "cut").length, 1);
  const words = document.querySelector("span");
  assert.ok(words);
  words.style.overflowX = "auto";
  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "cut").length, 0);
  words.style.overflowX = "hidden";
  words.style.textOverflow = "ellipsis";
  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "cut").length, 0);
});

test("does not mistake a separator in an inline span for the end of the whole line", () => {
  document.body.innerHTML = `<div data-box="16,0,300,20"><span data-box="16,0,40,20">2 min </span><span data-box="56,0,10,20">· </span><span data-box="66,0,100,20">Level A2</span></div>`;
  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "line-end").length, 0);
});

test("a bottom tab name cannot hide its words behind an ellipsis", () => {
  document.body.innerHTML = `<nav data-slot="learn-bottom-navigation" data-box="0,0,390,88">
    <a data-box="16,0,80,88"><span data-box="16,0,20,20"></span>
      <span style="overflow-x:hidden; text-overflow:ellipsis" data-box="16,24,60,20">
        <span data-box="16,24,140,20">Aujourd'hui</span>
      </span>
    </a></nav>`;

  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "cut").length, 1);
});

test("a learner-chosen buddy name may end its last tab line with an ellipsis", () => {
  document.body.innerHTML = `<nav data-slot="learn-bottom-navigation" data-box="0,0,390,65">
    <a data-box="16,0,80,64"><span data-box="16,0,20,20"></span>
      <span data-custom="true" data-slot="tab-title" style="overflow-x:hidden; text-overflow:ellipsis" data-box="16,24,60,20">
        <span data-box="16,24,180,20">Professor Bartholomew Jr</span>
      </span>
    </a></nav>`;

  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "cut").length, 0);
});

test("a path row's title is judged even when it is a plain span", () => {
  document.body.innerHTML = `<span data-slot="path-row-words" style="display:flex; flex-direction:column" data-box="88,0,214,120">
    <span data-box="88,0,214,120">Master quantum physics, from zero</span>
  </span>`;

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const lineStart = [0, 15, 29].findLast((start) => this.startOffset >= start) ?? 0;
    const top = [15, 29].filter((start) => this.startOffset >= start).length * 40;
    const rect = new DOMRect(88 + 8 * (this.startOffset - lineStart), top, 8, 40);

    return {
      0: rect,
      item: () => rect,
      length: 1,
      [Symbol.iterator]: () => [rect][Symbol.iterator](),
    };
  });

  assert.equal(evaluateCapture(read()).filter((part) => part.rule === "lone-word").length, 1);
});

const textColumnMisses = () =>
  evaluateCapture(read()).filter((part) => part.rule === "text-column");

test("a page's title keeps its letters inside its column, and words a sideways strip clips aren't judged (#3958)", () => {
  document.body.innerHTML = `<main data-slot="page" style="padding:0 16px" data-box="0,0,390,600">
    <h1 id="title" data-box="16,0,358,40">Learn Spanish for travel</h1>
    <div style="overflow-x:auto" data-box="16,60,358,40">
      <span data-box="16,60,600,40">Monday Tuesday Wednesday Thursday Friday</span>
    </div>
  </main>`;

  assert.deepEqual(textColumnMisses(), []);
  const title = document.querySelector<HTMLElement>("#title");
  assert.ok(title);
  title.dataset.box = "0,0,358,40";

  assert.deepEqual(
    textColumnMisses().map((part) => part.detail),
    ['"Learn Spanish for travel" starts 16 past it and ends 16 inside it'],
  );
});

test("a public page's text keeps to the container its band lays out in (#3958)", () => {
  document.body.innerHTML = `<div data-slot="public-page" data-box="0,0,390,800">
    <main data-box="0,0,390,800">
      <section style="max-width:1200px; padding:0 16px" data-box="0,0,390,200">
        <h1 id="hero" data-box="16,0,358,80">Learn anything, at your level</h1>
      </section>
    </main>
  </div>`;

  assert.deepEqual(textColumnMisses(), []);
  const hero = document.querySelector<HTMLElement>("#hero");
  assert.ok(hero);
  hero.dataset.box = "4,0,358,80";
  assert.equal(textColumnMisses().length, 1);
});

test("a right-to-left title is judged by its letters, whichever end its first one is on (#3958)", () => {
  document.body.innerHTML = `<main data-slot="page" style="padding:0 16px; direction:rtl" data-box="0,0,390,600">
    <h1 data-box="0,0,374,40">עברית</h1>
  </main>`;

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const rect = new DOMRect(200 - 50 * this.startOffset, 0, 50, 40);

    return {
      0: rect,
      item: () => rect,
      length: 1,
      [Symbol.iterator]: () => [rect][Symbol.iterator](),
    };
  });

  assert.deepEqual(
    textColumnMisses().map((part) => part.detail),
    ['"עברית" starts 16 past it and ends 124 inside it'],
  );
});

test("a public page's grid splits its band into columns of their own (#3958)", () => {
  document.body.innerHTML = `<div data-slot="public-page" data-box="0,0,1440,900">
    <section style="max-width:1280px; padding:0 32px; display:grid; grid-template-columns:600px 444px" data-box="80,0,1280,600">
      <div data-box="112,0,600,400"><h1 id="hero" data-box="112,0,600,80">Pass the bar exam</h1></div>
      <div data-box="768,0,444,400"><p data-box="768,0,444,40">A plan for each day</p></div>
    </section>
  </div>`;

  assert.deepEqual(textColumnMisses(), []);
  const hero = document.querySelector<HTMLElement>("#hero");
  assert.ok(hero);
  hero.dataset.box = "112,0,700,80";

  assert.deepEqual(
    textColumnMisses().map((part) => part.detail),
    ['"Pass the bar exam" starts on it and ends 100 past it'],
  );
});

test("a right-to-left strip fades only toward where it continues, its left end at first (#3958)", () => {
  document.body.innerHTML = `<main data-slot="page" style="padding:0 16px" data-box="0,0,390,600">
    <div data-slot="sideways-scroll" style="overflow-x:auto; direction:rtl" data-box="0,0,390,40">
      <span data-box="-210,0,600,40">שני שלישי רביעי חמישי שישי</span>
    </div>
  </main>`;

  const strip = document.querySelector<HTMLElement>("[data-slot=sideways-scroll]");
  assert.ok(strip);

  Object.defineProperties(strip, {
    clientWidth: { value: 390 },
    scrollLeft: { value: 0 },
    scrollWidth: { value: 600 },
  });

  assert.deepEqual(
    textColumnMisses().map((part) => part.detail),
    ['"שני שלישי רביעי חמישי שישי" starts on it and ends 16 past it'],
  );
});
