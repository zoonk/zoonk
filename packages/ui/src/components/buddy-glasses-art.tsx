import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { useId } from "react";
import { BuddyGlassesFrame, type GlassesTone } from "./_buddy/buddy-glasses";

export type { GlassesTone } from "./_buddy/buddy-glasses";

/**
 * One size of box for every pair alone, temples included: 90 by 50 units of the face, so pairs side
 * by side share a size. Each box centers on its pair's ink, so a pair sits on the middle of its row
 * or tile: most pairs on the eyes (x 60, y 58), the monocle on its lens and chain, the flip-up's
 * raised shades and the half-moon's low lenses on what they draw.
 */
const GLASSES_BOX = { height: 50, width: 90 } as const;

const GLASSES_MIDDLE: Partial<Record<BuddyGlasses, { x?: number; y: number }>> = {
  aviator: { y: 59 },
  catEye: { y: 57 },
  flipUp: { y: 51.7 },
  halfMoon: { y: 63.1 },
  monocle: { x: 80, y: 60.3 },
  star: { y: 57 },
};

/**
 * A pair of glasses alone, drawn as the buddy wears it. `outline` is the same frame in the text
 * color with no lens or shine, for a pair the learner hasn't earned yet. Omit `label` only when
 * adjacent text already names the pair.
 */
function BuddyGlassesArt({
  className,
  glasses,
  label,
  tone = "color",
  ...props
}: Omit<React.ComponentProps<"svg">, "children" | "viewBox"> & {
  glasses: BuddyGlasses;
  label?: string;
  tone?: GlassesTone;
}) {
  const uid = useId().replaceAll(/[^\w-]/gu, "");
  const { height, width } = GLASSES_BOX;
  const middle = GLASSES_MIDDLE[glasses];
  const x = (middle?.x ?? 60) - width / 2;
  const y = (middle?.y ?? 58) - height / 2;

  return (
    <svg
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(
        "h-auto w-16 shrink-0 overflow-visible dark:[--glasses-ink:var(--color-foreground)]",
        className,
      )}
      data-glasses={glasses}
      data-slot="buddy-glasses"
      data-tone={tone}
      focusable="false"
      role={label ? "img" : undefined}
      viewBox={`${x} ${y} ${width} ${height}`}
      {...props}
    >
      <BuddyGlassesFrame chain="short" glasses={glasses} tone={tone} uid={uid} />
    </svg>
  );
}

export { BuddyGlassesArt };
