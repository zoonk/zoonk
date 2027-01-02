/* oxlint-disable unicorn/consistent-function-scoping -- Each reader is sent to the page on its own, so its helpers live inside it (`page-helpers.mts`). */
import { type CDPSession, type Page } from "@playwright/test";
import { TARGET_SELECTOR } from "../../packages/testing/src/accessibility/target-size.ts";

/** The page under an open sheet or dialog is out of reach. */
const REACHABLE_TARGETS = `:is(${TARGET_SELECTOR}):not([inert], [inert] *, [aria-hidden=true], [aria-hidden=true] *)`;

/** Each control whose focus ring a box around it cuts, while Chrome holds `:focus-visible` on all of them. */
export function readCutRings(selector: string): string[] {
  const SUBPIXEL = 0.5;

  /** A box out of the flow is cut only from where it's placed. */
  const getOuterBox = (box: Element): Element | null => {
    const { position } = getComputedStyle(box);

    if (position === "absolute" && box instanceof HTMLElement) {
      return box.offsetParent;
    }

    return position === "fixed" ? null : box.parentElement;
  };

  const listRooms = (control: Element, outer: Element) => {
    const { overflowX, overflowY } = getComputedStyle(outer);
    const box = control.getBoundingClientRect();
    const edge = outer.getBoundingClientRect();
    const { clientHeight, clientWidth, scrollHeight, scrollLeft, scrollTop, scrollWidth } = outer;

    return [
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
    ].filter(({ clips }) => clips !== "visible");
  };

  return [...document.querySelectorAll(selector)].flatMap((control) => {
    const ring = Math.max(0, ...globalThis.zoonkPage.rings(control));

    if (ring === 0 || !globalThis.zoonkPage.shown(control)) {
      return [];
    }

    // Where a box can still scroll, a control can happen to stand at any edge around it.
    const scrolling = new Set<string>();

    for (let box = getOuterBox(control); box && box !== document.body; box = getOuterBox(box)) {
      const rooms = listRooms(control, box);

      for (const { side } of rooms.filter(({ isEnd }) => !isEnd)) {
        scrolling.add(side);
      }

      const sides = rooms
        .filter(
          ({ room, side }) => !scrolling.has(side) && room > -SUBPIXEL && room < ring - SUBPIXEL,
        )
        .map(({ side }) => side);

      if (sides.length > 0) {
        const holder = box.closest<HTMLElement>("[data-slot]")?.dataset.slot ?? box.className;
        const name = globalThis.zoonkPage.label(control);
        return [`${holder} cuts the ${sides.join(" and ")} of the ring around "${name}"`];
      }
    }

    return [];
  });
}

/** Each control that a press on it or beside it misses, though it's the nearest that reaches there. */
export function readCoveredControls(selector: string): string[] {
  const EDGE = 0.1;
  const MIDDLE = 0.5;
  /** Inside the 14px that a 16px icon's 44px press area adds on each side. */
  const BESIDE_PX = 6;
  const TOLERANCE_PX = 2;

  const measure = ({ bottom, left, right, top }: DOMRect, x: number, y: number) =>
    Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));

  const listPlaces = (from: number, size: number) => [
    from - BESIDE_PX,
    from + size * EDGE,
    from + size * MIDDLE,
    from + size * (1 - EDGE),
    from + size + BESIDE_PX,
  ];

  return [...document.querySelectorAll(selector)].flatMap((control) => {
    if (!globalThis.zoonkPage.shown(control)) {
      return [];
    }

    const box = control.getBoundingClientRect();

    for (const x of listPlaces(box.left, box.width)) {
      for (const y of listPlaces(box.top, box.height)) {
        const layers = document.elementsFromPoint(x, y);
        const pressed = layers[0]?.closest(selector);

        // Where it's scrolled out of sight or doesn't reach, it has no layer.
        if (pressed && layers.some((layer) => control.contains(layer))) {
          const over = pressed.getBoundingClientRect();

          // The ✕ in a card's corner reaches over the card it's drawn on by design.
          const isDrawnOnIt =
            measure(box, over.left + over.width / 2, over.top + over.height / 2) === 0;

          const bar = globalThis.zoonkPage.passingBar(control, pressed);
          const isUnderBar = bar !== null && y >= bar.top && y <= bar.bottom;

          if (
            !isDrawnOnIt &&
            !isUnderBar &&
            measure(box, x, y) + TOLERANCE_PX < measure(over, x, y)
          ) {
            const { label } = globalThis.zoonkPage;
            return [`a press nearest to "${label(control)}" opens "${label(pressed)}"`];
          }
        }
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
    selector: REACHABLE_TARGETS,
  });

  const hold = (forcedPseudoClasses: string[]) =>
    Promise.all(
      nodeIds.map((nodeId) => cdp.send("CSS.forcePseudoState", { forcedPseudoClasses, nodeId })),
    );

  await hold(["focus-visible"]);
  const cut = await page.evaluate(readCutRings, REACHABLE_TARGETS);
  await hold([]);
  await cdp.send("CSS.disable");
  await cdp.send("DOM.disable");
  const covered = await page.evaluate(readCoveredControls, REACHABLE_TARGETS);

  return [
    ...cut.map((found) => `Zoonk focus ring: ${found}`),
    ...covered.map((found) => `Zoonk press area: ${found} (see \`hit-area-nearest\`)`),
  ];
}
