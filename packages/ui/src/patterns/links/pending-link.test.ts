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

  it("lets a busy link be tapped again, so a navigation the browser stopped can be retried", () => {
    loginLink().focus();

    expect(click(loginLink())).toBe(true);

    expect(click(loginLink().querySelector("span")!)).toBe(true);
    expect(loginLink().getAttribute("aria-busy")).toBe("true");
    expect(loginLink().hasAttribute("aria-disabled")).toBe(false);
    expect(document.activeElement).toBe(loginLink());
  });
});
