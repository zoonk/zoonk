import { readDuration, readEasing } from "@zoonk/ui/lib/motion";
import { useLayoutEffect, useRef } from "react";
import { DrawnIcon } from "./drawn-icon";
import { type Situation } from "./situation";

function getMiddle({ height, left, top, width }: DOMRect) {
  return { x: left + width / 2, y: top + height / 2 };
}

/** Travels from where it was asked about to the answer it belongs to, once, as it comes in. */
function useTravel(from: DOMRect | null) {
  const mark = useRef<HTMLSpanElement>(null);
  const start = useRef(from);

  useLayoutEffect(() => {
    const element = mark.current;
    const was = start.current;

    if (!element || !was) {
      return;
    }

    const now = element.getBoundingClientRect();
    const [old, own] = [getMiddle(was), getMiddle(now)];
    const way = `translate(${old.x - own.x}px, ${old.y - own.y}px)`;

    const travel = element.animate(
      [{ transform: `${way} scale(${was.width / now.width})` }, { transform: "none" }],
      { duration: readDuration(element, "settle"), easing: readEasing(element, "out") },
    );

    return () => travel.cancel();
  }, []);

  return mark;
}

function LandedMark({
  from,
  situation: { icon, text },
}: {
  from: DOMRect | null;
  situation: Situation;
}) {
  return (
    <span
      className="bg-background ring-success pointer-events-none relative z-10 flex size-8 items-center justify-center rounded-full ring-[1.5px] ring-inset [@media(height<41rem)]:size-7"
      ref={useTravel(from)}
    >
      <DrawnIcon className="size-5.5 [@media(height<41rem)]:size-5" name={icon} size={22} />
      <span className="sr-only">{text}</span>
    </span>
  );
}

export function LandedSituations({
  from,
  landed,
}: {
  from: DOMRect | null;
  landed: readonly Situation[];
}) {
  return (
    <span className="flex items-center -space-x-2">
      {landed.map((situation) => (
        <LandedMark from={from} key={situation.id} situation={situation} />
      ))}
    </span>
  );
}
