type Shift = { amount: number; direction: "down" | "left" | "right" | "up" };

export function shiftOffset({ amount, direction }: Shift): number {
  return direction === "right" || direction === "up" ? amount : -amount;
}
