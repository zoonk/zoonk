// `click` too: VoiceOver on older Safari activates a control with only a click.
const INPUT_EVENTS = ["click", "keydown", "pointerdown", "touchstart", "wheel"] as const;

let firstInput: Promise<void> | null = null;
let hadInput = false;

/**
 * Resolves on the first key, tap, click or wheel turn the browser reports as the person's own
 * (`isTrusted`), so a visit that does nothing on the page is never counted. A pointer that only moves
 * doesn't count: the person hasn't done anything yet.
 */
export function afterFirstInput(): Promise<void> {
  firstInput ??= new Promise((resolve) => {
    const controller = new AbortController();

    const onInput = (event: Event) => {
      if (!event.isTrusted) {
        return;
      }

      hadInput = true;
      controller.abort();
      resolve();
    };

    for (const type of INPUT_EVENTS) {
      globalThis.addEventListener(type, onInput, {
        capture: true,
        passive: true,
        signal: controller.signal,
      });
    }
  });

  return firstInput;
}

export function hadFirstInput(): boolean {
  return hadInput;
}
