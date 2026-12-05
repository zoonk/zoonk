// @vitest-environment jsdom
import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { read, setUpProbeDom } from "./alignment-probe-dom.mts";
import { evaluateCapture } from "./alignment.mts";

setUpProbeDom();

test("records the browser's line breaks, rather than the text node's unbroken sentence", () => {
  document.body.innerHTML = '<h1 data-box="16,0,120,40">Faltam só 3 dias</h1>';

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
    const lineStart = this.startOffset >= 12 ? 12 : 0;

    const rect = new DOMRect(
      16 + 8 * (this.startOffset - lineStart),
      lineStart > 0 ? 20 : 0,
      8,
      20,
    );

    return {
      0: rect,
      item: () => rect,
      length: 1,
      [Symbol.iterator]() {
        return [rect][Symbol.iterator]();
      },
    };
  });

  const capture = read();

  assert.deepEqual(capture.elements.find((part) => part.part === "text")?.lineTexts, [
    "Faltam só 3",
    "dias",
  ]);

  assert.equal(evaluateCapture(capture).filter((part) => part.rule === "lone-word").length, 1);
});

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
