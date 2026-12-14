export function firstTaskControl(body: HTMLElement | null | undefined) {
  const controls = body?.querySelectorAll<HTMLElement | SVGElement>(
    "button, input, select, textarea, a[href], [tabindex]",
  );

  return (
    controls &&
    [...controls].find(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        !element.closest("[inert]") &&
        element.checkVisibility({ visibilityProperty: true }),
    )
  );
}
