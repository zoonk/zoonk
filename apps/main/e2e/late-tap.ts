/** A touch as the browser stamps it when the finger lands. Make it, then deliver it later, as a slow phone does. */
export function createTap(): Event[] {
  const pointer = { bubbles: true, cancelable: true, pointerType: "touch" };

  return [
    new PointerEvent("pointerdown", pointer),
    new PointerEvent("pointerup", pointer),
    new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
  ];
}

export async function deliverTap(
  button: Element,
  { afterMs, tap }: { afterMs: number; tap: Event[] },
) {
  await new Promise((resolve) => {
    setTimeout(resolve, afterMs);
  });

  for (const event of tap) {
    button.dispatchEvent(event);
  }
}
