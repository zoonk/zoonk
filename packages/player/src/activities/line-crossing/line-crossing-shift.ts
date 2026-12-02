type Shift = { amount: number; direction: "down" | "left" | "right" | "up" };

/** How far the real change moves its line, signed along the axis it moves on. */
export function shiftOffset({ amount, direction }: Shift): number {
  return direction === "right" || direction === "up" ? amount : -amount;
}
