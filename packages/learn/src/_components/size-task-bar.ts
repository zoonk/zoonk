/** Balance the buttons' actual widths, including translated labels and the collapsed aside's toggle. */
export function sizeTaskBar(bar: HTMLElement) {
  const sides = bar.querySelectorAll<HTMLElement>(":scope > [data-task-side]");

  const update = () => {
    const style = getComputedStyle(bar);
    const width = bar.clientWidth - Number(style.paddingInlineStart.replace("px", "")) * 2;
    const side = Math.max(0, ...Array.from(sides, (item) => item.offsetWidth));
    bar.style.setProperty("--side", `${side}px`);

    bar.toggleAttribute(
      "data-stacked",
      width - 2 * side < 10 * Number(style.fontSize.replace("px", "")),
    );
  };

  update();
  const observer = new ResizeObserver(update);
  observer.observe(bar);

  for (const side of sides) {
    observer.observe(side);
  }

  return () => observer.disconnect();
}
