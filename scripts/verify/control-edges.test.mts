// @vitest-environment jsdom
import assert from "node:assert/strict";
import { beforeEach, test, vi } from "vitest";
import { readCoveredControls, readCutRings } from "./control-edges.mts";
import { installPageHelpers } from "./page-helpers.mts";

const RING = "box-shadow: rgb(0, 0, 0) 0px 0px 0px 3px";

/** Its place on the page, as `left,top,width,height`. */
function boxOf(element: HTMLElement): DOMRect {
  const [left, top, width, height] = (element.dataset.box ?? "0,0,0,0").split(",").map(Number);
  return new DOMRect(left, top, width, height);
}

beforeEach(() => {
  installPageHelpers();

  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function read(
    this: HTMLElement,
  ) {
    return boxOf(this);
  });

  Object.defineProperty(Element.prototype, "checkVisibility", {
    configurable: true,
    value: () => true,
  });
});

function showTabs(row: string) {
  document.body.innerHTML = `<div data-slot="horizontal-scroll"><div data-box="${row}" style="overflow: hidden">
    <a aria-label="Experience" data-box="20,100,88,30" href="/experience" style="${RING}"></a>
    <a aria-label="Projects" data-box="110,100,70,30" href="/projects" style="${RING}"></a>
    <a aria-label="Scrolled away" data-box="370,100,80,30" href="/skills" style="${RING}"></a>
  </div></div>`;
}

test("a scrolling row that ends where its tabs do cuts their focus rings", () => {
  showTabs("20,100,380,38");

  assert.deepEqual(readCutRings("a"), [
    'horizontal-scroll cuts the left and top of the ring around "Experience"',
    'horizontal-scroll cuts the top of the ring around "Projects"',
    'horizontal-scroll cuts the top of the ring around "Scrolled away"',
  ]);

  showTabs("14,92,386,46");
  assert.deepEqual(readCutRings("a"), []);
});

/** Two links side by side or one over the other, the second lying over the first's press area. */
function showLinks({ boxes, reaches }: { boxes: [string, string]; reaches: [DOMRect, DOMRect] }) {
  document.body.innerHTML = `<a aria-label="LinkedIn" data-box="${boxes[0]}" href="/one"></a>
    <a aria-label="Instagram" data-box="${boxes[1]}" href="/two"></a>`;

  const links = [...document.querySelectorAll("a")].toReversed();

  document.elementsFromPoint = (x, y) =>
    links.filter((_, index) => {
      const reach = reaches[1 - index];

      return reach && x >= reach.left && x <= reach.right && y >= reach.top && y <= reach.bottom;
    });
}

test("a press nearer to one of two icons opens it, however far their press areas reach", () => {
  const boxes: [string, string] = ["100,100,16,16", "136,100,16,16"];

  showLinks({ boxes, reaches: [new DOMRect(86, 86, 44, 44), new DOMRect(122, 86, 44, 44)] });

  assert.deepEqual(readCoveredControls("a"), ['a press nearest to "LinkedIn" opens "Instagram"']);

  showLinks({ boxes, reaches: [new DOMRect(91, 86, 44, 44), new DOMRect(127, 86, 44, 44)] });
  assert.deepEqual(readCoveredControls("a"), []);
});

test("a row's press area over the row above is found, and a button drawn on a card isn't", () => {
  showLinks({
    boxes: ["0,0,200,32", "0,34,200,32"],
    reaches: [new DOMRect(0, -6, 200, 44), new DOMRect(0, 28, 200, 44)],
  });

  assert.deepEqual(readCoveredControls("a"), ['a press nearest to "LinkedIn" opens "Instagram"']);

  showLinks({
    boxes: ["0,0,200,120", "170,8,24,24"],
    reaches: [new DOMRect(0, 0, 200, 120), new DOMRect(160, -2, 44, 44)],
  });

  assert.deepEqual(readCoveredControls("a"), []);
});

test("a row the page can scroll out from under a pinned bar isn't covered, and one it can't is", () => {
  document.body.innerHTML = `<a aria-label="Stage 2" data-box="0,0,390,59" href="/stage"></a>
    <div data-box="0,0,390,103" style="position: sticky"><a aria-label="All" data-box="14,64,54,30" href="/all"></a></div>`;

  const links = [...document.querySelectorAll("a")].toReversed();
  const reaches = [new DOMRect(14, 50, 54, 58), new DOMRect(0, 0, 390, 59)];

  document.elementsFromPoint = (_, y) =>
    links.filter((_link, index) => {
      const reach = reaches[index];
      return reach && y >= reach.top && y <= reach.bottom;
    });

  vi.stubGlobal("scrollY", 163);
  assert.deepEqual(readCoveredControls("a"), []);

  vi.stubGlobal("scrollY", 0);
  assert.deepEqual(readCoveredControls("a"), ['a press nearest to "Stage 2" opens "All"']);
  vi.unstubAllGlobals();
});
