// @vitest-environment jsdom
import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { read, setHit, setUpProbeDom } from "./alignment-probe-dom.mts";
import { evaluateCapture } from "./alignment.mts";

setUpProbeDom();

function hits(rule: string) {
  return evaluateCapture(read()).filter((finding) => finding.rule === rule);
}

describe("alignment across layout boundaries", () => {
  it("keeps smaller text before a large title on the same line, in reading order", () => {
    document.body.innerHTML =
      '<h1 data-box="16,0,358,40"><span data-box="16,23,24,14">New</span> Learn words</h1>';

    vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function rects(this: Range) {
      const small = this.commonAncestorContainer.parentElement?.matches("span");
      const rect = small ? new DOMRect(16, 23, 8, 14) : new DOMRect(24, 0, 8, 40);

      return {
        0: rect,
        item: () => rect,
        length: 1,
        [Symbol.iterator]: () => [rect][Symbol.iterator](),
      };
    });

    assert.deepEqual(read().elements.find((part) => part.part === "text")?.lineTexts, [
      "New Learn words",
    ]);

    assert.deepEqual(hits("lone-word"), []);
  });

  it.each([
    [
      '<span data-box="16,0,220,20">Go <img data-box="36,0,200,20"></span>',
      "image wider than its clip",
    ],
    [
      '<p style="margin:0;border:1px solid black" data-box="16,0,120,60"><span data-box="20,4,30,20">Tag</span></p>',
      "bordered box taller than its clip",
    ],
  ])("measures clipped content: %s (%s)", (content) => {
    document.body.innerHTML = `<div style="overflow-x:hidden;overflow-y:hidden" data-box="16,0,120,30">${content}</div>`;

    vi.spyOn(Range.prototype, "getClientRects").mockImplementation(() => {
      const rect = new DOMRect(20, 4, 30, 20);

      return {
        0: rect,
        item: () => rect,
        length: 1,
        [Symbol.iterator]: () => [rect][Symbol.iterator](),
      };
    });

    assert.equal(hits("cut").length, 1);
  });

  it("does not fold an escaping fixed subtree back into its parent's ink", () => {
    document.body.innerHTML = `<div style="overflow-y:hidden" data-box="16,0,200,100"><p data-box="16,0,200,20">Short page<span style="position:fixed" data-box="16,700,100,44"><button data-box="16,700,100,44">Continue</button></span></p></div>`;
    assert.deepEqual(hits("cut"), []);
    const clip = document.querySelector("div");
    assert.ok(clip);
    clip.style.transform = "translateZ(0)";
    assert.equal(hits("cut").length, 1);
  });

  it.each(["section"])("measures clipped route content without counting the rail in %s", (tag) => {
    document.body.innerHTML = `
      <${tag} ${tag === "section" ? 'data-slot="route-stop"' : ""} style="position:relative;overflow-y:clip" data-box="16,0,358,130">
        <h2 data-box="44,0,300,26">
          <span data-slot="route-mark" aria-hidden="true" style="position:absolute" data-box="24,13,0,0">
            <span style="position:absolute;background-color:rgb(240, 220, 200)" data-box="22,13,4,100000"></span>
          </span>
          Course outline
        </h2>
      </${tag}>`;

    assert.deepEqual(hits("cut"), []);

    const stop = document.querySelector(tag);
    assert.ok(stop);
    stop.insertAdjacentHTML("beforeend", '<p data-box="44,119,200,24">Chapter one</p>');
    assert.equal(hits("cut")[0]?.measured, 13);
  });

  it("lets a marketing stage crop its product screen, but not words on the stage", () => {
    document.body.innerHTML = `
      <div data-slot="marketing-stage" style="overflow:hidden" data-box="0,0,390,300">
        <div data-slot="product-frame" style="overflow:hidden;background-color:rgb(255, 255, 255)" data-box="24,24,342,700">
          <img data-box="24,24,342,700">
        </div>
      </div>`;

    assert.deepEqual(hits("cut"), []);

    const stage = document.querySelector("[data-slot=marketing-stage]");
    assert.ok(stage);
    stage.insertAdjacentHTML("beforeend", '<p data-box="24,290,200,24">Caption</p>');
    assert.equal(hits("cut").length, 1);
  });

  it("ignores an absolute descendant with a viewport containing block, but not a local one", () => {
    document.body.innerHTML = `<div style="overflow-y:hidden" data-box="16,0,200,100"><span style="position:absolute" data-box="16,700,100,44"><button data-box="16,700,100,44">Continue</button></span></div>`;
    assert.deepEqual(hits("cut"), []);
    const clip = document.querySelector("div");
    assert.ok(clip);
    clip.style.position = "relative";
    assert.equal(hits("cut").length, 1);
  });

  it("requires a kit scroller slot even when a plain scroller has a mask", () => {
    document.body.innerHTML =
      '<div style="overflow-x:auto;mask-image:linear-gradient(to right, transparent, black 16px)" data-box="16,0,200,100"><div data-box="16,0,600,100">Calendar</div></div>';

    const viewport = document.querySelector("div");
    assert.ok(viewport);
    Object.defineProperties(viewport, { clientWidth: { value: 200 }, scrollWidth: { value: 600 } });
    assert.equal(hits("cut").length, 1);
    viewport.dataset.slot = "contribution-calendar-viewport";
    viewport.style.maskImage = "none";
    assert.deepEqual(hits("cut"), []);
  });

  it("measures the command field as a single control with an embedded Escape keycap", () => {
    document.body.innerHTML = `
      <div data-box="448,108,592,52">
        <div data-slot="command-search-field" data-box="448,108,592,52">
          <input placeholder="Search or ask…" data-box="448,108,531.58,52">
          <button aria-keyshortcuts="Escape" data-box="991.58,124,28.42,20">Cancel Esc</button>
        </div>
      </div>`;

    assert.deepEqual(hits("one-height"), []);
    assert.equal(read().elements.filter((element) => element.part === "control").length, 1);
  });

  it("uses an outlined row control's box for its end edge", () => {
    document.body.innerHTML = `
      <div data-slot="list-group" data-box="16,0,358,60">
        <div data-slot="list-row" data-box="16,0,358,60">
          <span data-slot="list-row-title" data-box="16,20,94,20">Where you live</span>
          <button style="border:1px solid rgb(80, 80, 80)" data-box="265,8,109,44">
            <span data-box="280,22,40,16">Not set</span>
            <span data-slot="fold-chevron" style="background-color:rgb(20, 20, 20)" data-box="346,27,6,9"></span>
          </button>
        </div>
      </div>`;

    assert.deepEqual(hits("end-edge"), []);
  });

  it("counts a sidebar row wrapper's own padding in the declared gap", () => {
    document.body.innerHTML = `
      <div data-slot="sidebar-footer" style="display:flex;flex-direction:column;row-gap:2px" data-box="12,0,215,82">
        <div style="padding-bottom:8px" data-box="12,0,215,44">
          <a data-box="12,0,215,36">Build my plan</a>
        </div>
        <button data-box="12,46,215,36">Send feedback</button>
      </div>`;

    assert.deepEqual(hits("gap"), []);

    const wrapper = document.querySelector("[data-slot=sidebar-footer] > div");
    assert.ok(wrapper instanceof HTMLElement);
    wrapper.style.paddingBottom = "4px";
    assert.equal(hits("gap")[0]?.measured, 4);
  });

  it("counts a drawer sheet as its own surface over a page with a filled action", () => {
    document.body.innerHTML = `<button style="--button-variant:default" data-box="16,20,120,44">Next</button><div data-slot="drawer-popup" aria-label="Ask" data-box="0,400,390,444"><button style="--button-variant:default" data-box="16,700,358,44">Create a free account</button></div>`;
    setHit(document.querySelector("[data-slot=drawer-popup] button"));
    assert.notEqual(read().activeSurface, "page");
    assert.deepEqual(hits("one-filled"), []);
    const second = document.createElement("button");
    second.style.setProperty("--button-variant", "default");
    second.dataset.box = "16,750,358,44";
    second.textContent = "Another action";
    document.querySelector("[data-slot=drawer-popup]")?.append(second);
    assert.equal(hits("one-filled").length, 1);
  });

  it("recognizes a drawer whose popup has a screen-specific slot name", () => {
    document.body.innerHTML = `
      <button style="--button-variant:default" data-box="16,784,306,44">Continue</button>
      <div data-slot="drawer-viewport" data-box="0,0,390,844">
        <div role="dialog" data-slot="lesson-question-drawer" data-box="0,253,390,591">
          <a href="/login" style="--button-variant:default" data-box="16,776,358,44">Create a free account</a>
        </div>
      </div>`;

    setHit(document.querySelector("[role=dialog] a"));
    assert.deepEqual(hits("one-filled"), []);
    assert.notEqual(read().activeSurface, "page");
  });
});
