/* oxlint-disable unicorn/consistent-function-scoping -- Each reader is sent to the page on its own, so its helpers live inside it (`page-helpers.mts`). */
import { type CDPSession, type Page } from "@playwright/test";
import { TARGET_SELECTOR } from "../../packages/testing/src/accessibility/target-size.ts";

/** Each control whose focus ring a box around it cuts, while Chrome holds `:focus-visible` on all of them. */
export function readCutRings(selector: string): string[] {
  /** Browsers lay out in fractions of a pixel. */
  const SLACK_PX = 0.5;

  /** What can cut it next: a box out of the flow is cut only from where it's placed. */
  const getOuterBox = (box: Element): Element | null => {
    const { position } = getComputedStyle(box);

    if (position === "absolute" && box instanceof HTMLElement) {
      return box.offsetParent;
    }

    return position === "fixed" ? null : box.parentElement;
  };

  const findCut = (control: Element, outer: Element, ring: number) => {
    const { overflowX, overflowY } = getComputedStyle(outer);
    const box = control.getBoundingClientRect();
    const edge = outer.getBoundingClientRect();
    const { clientHeight, clientWidth, scrollHeight, scrollLeft, scrollTop, scrollWidth } = outer;

    // Only where the box can't scroll further: before that, any control can happen to stand at its edge.
    const rooms = [
      { clips: overflowX, isEnd: scrollLeft < 1, room: box.left - edge.left, side: "left" },
      {
        clips: overflowX,
        isEnd: scrollLeft + clientWidth > scrollWidth - 1,
        room: edge.right - box.right,
        side: "right",
      },
      { clips: overflowY, isEnd: scrollTop < 1, room: box.top - edge.top, side: "top" },
      {
        clips: overflowY,
        isEnd: scrollTop + clientHeight > scrollHeight - 1,
        room: edge.bottom - box.bottom,
        side: "bottom",
      },
    ];

    return rooms
      .filter(
        ({ clips, isEnd, room }) =>
          clips !== "visible" && isEnd && room > -SLACK_PX && room < ring - SLACK_PX,
      )
      .map(({ side }) => side);
  };

  return [...document.querySelectorAll(selector)].flatMap((control) => {
    const ring = Math.max(0, ...globalThis.zoonkPage.rings(control));

    if (ring === 0 || !globalThis.zoonkPage.shown(control)) {
      return [];
    }

    for (let box = getOuterBox(control); box && box !== document.body; box = getOuterBox(box)) {
      const sides = findCut(control, box, ring);

      if (sides.length > 0) {
        const holder = box.closest<HTMLElement>("[data-slot]")?.dataset.slot ?? box.className;
        const name = globalThis.zoonkPage.label(control);
        return [`${holder} cuts the ${sides.join(" and ")} of the ring around "${name}"`];
      }
    }

    return [];
  });
}

/** Each control that a press near its own edge misses, since a neighbor's press area lies over it. */
export function readCoveredControls(selector: string): string[] {
  /** Shares of the control's own box, near each edge and in the middle. */
  const EDGE = 0.1;
  const MIDDLE = 0.5;
  const shares = [EDGE, MIDDLE, 1 - EDGE];
  const places = shares.flatMap((across) => shares.map((down) => ({ across, down })));

  const holds = ({ bottom, left, right, top }: DOMRect, x: number, y: number) =>
    x >= left && x <= right && y >= top && y <= bottom;

  /** What's drawn over a control covers it by design: a pinned bar's button, the ✕ in a card's corner. */
  const isDrawnOver = (box: DOMRect, over: DOMRect, x: number, y: number) =>
    holds(over, x, y) || holds(box, over.left + over.width / 2, over.top + over.height / 2);

  return [...document.querySelectorAll(selector)].flatMap((control) => {
    if (!globalThis.zoonkPage.shown(control)) {
      return [];
    }

    const box = control.getBoundingClientRect();

    for (const { across, down } of places) {
      const x = box.left + box.width * across;
      const y = box.top + box.height * down;
      const layers = document.elementsFromPoint(x, y);
      const pressed = layers[0]?.closest(selector);

      if (
        pressed &&
        // A part of it that's scrolled out of sight has no layer there.
        layers.some((layer) => control.contains(layer)) &&
        !pressed.contains(control) &&
        !control.contains(pressed) &&
        !isDrawnOver(box, pressed.getBoundingClientRect(), x, y)
      ) {
        const { label } = globalThis.zoonkPage;
        return [`a press on "${label(control)}" opens "${label(pressed)}"`];
      }
    }

    return [];
  });
}

/**
 * What a picture of a page at rest can't show about its controls: a focus ring that's cut (craft X1)
 * and a press on one that opens its neighbor (craft Z3). Read before the full-page screenshot, which
 * ends touch emulation.
 */
export async function findControlEdges({ cdp, page }: { cdp: CDPSession; page: Page }) {
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });

  const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: TARGET_SELECTOR,
  });

  const hold = (forcedPseudoClasses: string[]) =>
    Promise.all(
      nodeIds.map((nodeId) => cdp.send("CSS.forcePseudoState", { forcedPseudoClasses, nodeId })),
    );

  await hold(["focus-visible"]);
  const cut = await page.evaluate(readCutRings, TARGET_SELECTOR);
  await hold([]);
  await cdp.send("CSS.disable");
  await cdp.send("DOM.disable");
  const covered = await page.evaluate(readCoveredControls, TARGET_SELECTOR);

  return [
    ...cut.map((found) => `Zoonk focus ring: ${found}`),
    ...covered.map((found) => `Zoonk press area: ${found} (see \`hit-area-nearest\`)`),
  ];
}
