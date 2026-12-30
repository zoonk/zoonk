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

/** A row of tabs as it scrolls sideways, from the row's own box. */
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

test("a press area over a neighbor's own box is found, and a control drawn over it isn't", () => {
  document.body.innerHTML = `<a aria-label="Courses" data-box="0,0,200,32" href="/courses"></a>
    <a aria-label="Pricing" data-box="0,34,200,32" href="/pricing"></a>`;

  const [courses, pricing] = document.querySelectorAll("a");
  assert.ok(courses && pricing);
  /** What lies at a point, topmost first, when the second one's press area starts at `top`. */
  const reachFrom = (top: number) => (_: number, y: number) =>
    y >= top ? [pricing, courses] : [courses];

  // A 44px press area around a 32px row reaches 6px over it, so 4px into the row 2px above.
  document.elementsFromPoint = reachFrom(28);
  assert.deepEqual(readCoveredControls("a"), ['a press on "Courses" opens "Pricing"']);

  document.elementsFromPoint = reachFrom(32);
  assert.deepEqual(readCoveredControls("a"), []);

  // The ✕ in a card's corner reaches over the card it's drawn on.
  courses.dataset.box = "0,0,200,120";
  pricing.dataset.box = "170,8,24,24";
  document.elementsFromPoint = reachFrom(0);
  assert.deepEqual(readCoveredControls("a"), []);
});
