import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";

/** Give the title its own row below 10rem of room, even before the buttons can be measured. */
export const middleStyle: CSSPropertiesWithVariables = {
  "--room": "max(var(--reserve, 0px), var(--side, var(--task-control)) + 0.5rem)",
  "--stack": "max(0, sign(10rem + 2 * var(--room) - 100cqi))",
  gridRowStart: "calc(1 + var(--stack))",
  marginInline: "calc((1 - var(--stack)) * var(--room))",
};

/** Balance the buttons' actual widths, including translated labels and the collapsed aside's toggle. */
export function sizeTaskBar(bar: HTMLElement) {
  const sides = bar.querySelectorAll<HTMLElement>(":scope > [data-task-side]");

  const update = () => {
    const side = Math.max(0, ...Array.from(sides, (item) => item.offsetWidth));
    bar.style.setProperty("--side", `${side}px`);
  };

  update();
  const observer = new ResizeObserver(update);

  for (const side of sides) {
    observer.observe(side);
  }

  return () => observer.disconnect();
}
