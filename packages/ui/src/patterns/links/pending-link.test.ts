import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PENDING_LINK_SCRIPT } from "./pending-link";

/** Whether the click went through: false once something cancelled it. */
function click(target: Element, init: MouseEventInit = {}) {
  const passed = target.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, ...init }),
  );

  vi.runAllTimers();
  return passed;
}

function loginLink() {
  return document.querySelector<HTMLAnchorElement>("a[data-pending-link]")!;
}

describe("the pending-link script", () => {
  beforeAll(() => {
    // The page runs it once, inline in its head.
    const script = document.createElement("script");
    script.textContent = PENDING_LINK_SCRIPT;
    document.head.append(script);
  });

  beforeEach(() => {
    vi.useFakeTimers();

    document.body.innerHTML = `
      <a data-pending-link href="#login"><span>Log in</span></a>
      <a href="#pricing">Pricing</a>
    `;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("marks a sign-in link as soon as it's tapped, from any part of it", () => {
    click(loginLink().querySelector("span")!);

    expect(loginLink().getAttribute("aria-busy")).toBe("true");
  });

  it("marks a link whose click the page stops on its way up, as React does while it hydrates", () => {
    loginLink().addEventListener("click", (event) => event.stopPropagation(), { once: true });
    click(loginLink());

    expect(loginLink().getAttribute("aria-busy")).toBe("true");
  });

  it("leaves the page as it is for a new tab or a click the page took over", () => {
    click(loginLink(), { metaKey: true });
    click(loginLink(), { button: 1 });

    loginLink().addEventListener("click", (event) => event.preventDefault(), { once: true });
    click(loginLink());

    click(document.querySelector('a[href="#pricing"]')!);

    expect(document.querySelectorAll("[aria-busy]")).toHaveLength(0);
  });

  it("lets a busy link be tapped again, so a navigation the browser stopped can be retried", () => {
    loginLink().focus();

    expect(click(loginLink())).toBe(true);

    expect(click(loginLink().querySelector("span")!)).toBe(true);
    expect(loginLink().getAttribute("aria-busy")).toBe("true");
    expect(loginLink().hasAttribute("aria-disabled")).toBe(false);
    expect(document.activeElement).toBe(loginLink());
  });

  it("keeps the mark through the page's own load, and clears it when going back restores the page", () => {
    click(loginLink());
    globalThis.dispatchEvent(new PageTransitionEvent("pageshow"));

    expect(loginLink().getAttribute("aria-busy")).toBe("true");

    globalThis.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));

    expect(loginLink().hasAttribute("aria-busy")).toBe(false);
  });
});
